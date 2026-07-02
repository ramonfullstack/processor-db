import { Injectable, Logger } from '@nestjs/common';
import mysql, { Connection, RowDataPacket } from 'mysql2/promise';
import {
  ConnectionTransport,
  DatabaseConnection,
  DatabaseProcessAdapter,
  DbProcess,
  KillProcessInput,
  KillResult,
  ProcessState,
} from '@dbpm/shared/domain';
import { SecretResolverService } from '../../secrets/secret-resolver.service';
import { SshTunnelService } from './ssh-tunnel.service';

interface MySqlSession {
  client: Connection;
  dispose(): Promise<void>;
}

interface ProcessListRow extends RowDataPacket {
  ID: number;
  USER: string | null;
  HOST: string | null;
  DB: string | null;
  COMMAND: string | null;
  TIME: number | null;
  STATE: string | null;
  INFO: string | null;
}

@Injectable()
export class MySqlAdapter implements DatabaseProcessAdapter {
  private readonly logger = new Logger(MySqlAdapter.name);

  constructor(
    private readonly secrets: SecretResolverService,
    private readonly sshTunnel: SshTunnelService,
  ) {}

  async testConnection(connection?: DatabaseConnection): Promise<boolean> {
    if (!connection) {
      return false;
    }
    const session = await this.openConnection(connection);
    try {
      await session.client.query('SELECT 1');
      return true;
    } finally {
      await session.dispose();
    }
  }

  async listProcesses(connection: DatabaseConnection): Promise<DbProcess[]> {
    const session = await this.openConnection(connection);
    try {
      const [rows] = await session.client.query<ProcessListRow[]>(
        'SELECT ID, USER, HOST, DB, COMMAND, TIME, STATE, INFO ' +
          'FROM information_schema.PROCESSLIST ' +
          'WHERE ID <> CONNECTION_ID()',
      );

      return rows.map((row) => this.mapProcess(connection, row));
    } finally {
      await session.dispose();
    }
  }

  async killProcess(
    connection: DatabaseConnection,
    input: KillProcessInput,
  ): Promise<KillResult> {
    const processId = Number(input.processId);
    if (!Number.isInteger(processId)) {
      throw new Error(`ID de processo MySQL invalido: ${input.processId}`);
    }

    const session = await this.openConnection(connection);
    try {
      // Captura a query antes de matar, para snapshot de auditoria.
      const [rows] = await session.client.query<ProcessListRow[]>(
        'SELECT INFO FROM information_schema.PROCESSLIST WHERE ID = ?',
        [processId],
      );
      const querySnippet = rows[0]?.INFO ?? undefined;

      // MySQL nao aceita placeholder em KILL; processId ja validado como inteiro.
      const statement =
        input.mode === 'query' ? `KILL QUERY ${processId}` : `KILL ${processId}`;
      await session.client.query(statement);

      return {
        ok: true,
        engine: connection.engine as KillResult['engine'],
        processId: input.processId,
        mode: input.mode,
        querySnippet,
        message:
          input.mode === 'query'
            ? `Query do processo ${processId} interrompida (KILL QUERY).`
            : `Sessao ${processId} encerrada (KILL).`,
      };
    } finally {
      await session.dispose();
    }
  }

  private async openConnection(
    connection: DatabaseConnection,
  ): Promise<MySqlSession> {
    const tunnel =
      connection.transport === ConnectionTransport.SSH_TUNNEL
        ? await this.sshTunnel.open(connection)
        : undefined;

    const password = this.secrets.resolve(
      connection.auth.credentials.password,
      `senha MySQL de ${connection.id}`,
    );

    const ssl = this.buildSsl(connection);

    try {
      const client = await mysql.createConnection({
        host: tunnel ? tunnel.host : connection.host,
        port: tunnel ? tunnel.port : connection.port,
        user: connection.username,
        password,
        database: connection.database,
        ssl,
        // Evita esperar indefinidamente por servidores remotos inacessiveis.
        connectTimeout: 10_000,
      });
      return {
        client,
        dispose: async () => {
          await client.end();
          if (tunnel) {
            await tunnel.close();
          }
        },
      };
    } catch (error) {
      if (tunnel) {
        await tunnel.close();
      }
      throw error;
    }
  }

  private buildSsl(connection: DatabaseConnection) {
    const ssl = connection.auth.ssl;
    if (!ssl?.enabled) {
      return undefined;
    }
    const ca = this.secrets.resolveOptional(
      ssl.caCert,
      `CA cert MySQL de ${connection.id}`,
    );
    return {
      rejectUnauthorized: ssl.rejectUnauthorized ?? true,
      ...(ca ? { ca } : {}),
    };
  }

  private mapProcess(
    connection: DatabaseConnection,
    row: ProcessListRow,
  ): DbProcess {
    const command = (row.COMMAND ?? '').toLowerCase();
    const state = (row.STATE ?? '').toLowerCase();
    const sql = row.INFO ?? row.COMMAND ?? '';

    let processState: ProcessState;
    if (command === 'sleep') {
      processState = ProcessState.IDLE;
    } else if (state.includes('lock') || state.includes('waiting')) {
      processState = ProcessState.WAITING;
    } else {
      processState = ProcessState.RUNNING;
    }

    return {
      id: String(row.ID),
      engine: connection.engine,
      connectionId: connection.id,
      user: row.USER ?? 'unknown',
      database: row.DB ?? connection.database,
      host: this.stripPort(row.HOST),
      state: processState,
      durationSeconds: row.TIME ?? 0,
      sql,
      waitInfo: row.STATE ?? undefined,
      sessionType: row.INFO ? 'query' : 'session',
    };
  }

  private stripPort(host: string | null): string {
    if (!host) {
      return 'unknown';
    }
    const lastColon = host.lastIndexOf(':');
    return lastColon > 0 ? host.slice(0, lastColon) : host;
  }
}
