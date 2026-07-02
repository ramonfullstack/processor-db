import { Injectable, Logger } from '@nestjs/common';
import { Client, ClientConfig } from 'pg';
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

interface PgSession {
  client: Client;
  dispose(): Promise<void>;
}

interface ActivityRow {
  pid: number;
  usename: string | null;
  datname: string | null;
  client_addr: string | null;
  state: string | null;
  wait_event: string | null;
  duration_seconds: string | number | null;
  query: string | null;
}

@Injectable()
export class PostgresAdapter implements DatabaseProcessAdapter {
  private readonly logger = new Logger(PostgresAdapter.name);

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
      const result = await session.client.query<ActivityRow>(
        `SELECT
           pid,
           usename,
           datname,
           host(client_addr) AS client_addr,
           state,
           wait_event,
           EXTRACT(EPOCH FROM (now() - COALESCE(query_start, state_change, backend_start)))::int AS duration_seconds,
           query
         FROM pg_stat_activity
         WHERE pid <> pg_backend_pid()
           AND backend_type = 'client backend'`,
      );

      return result.rows.map((row) => this.mapProcess(connection, row));
    } finally {
      await session.dispose();
    }
  }

  async killProcess(
    connection: DatabaseConnection,
    input: KillProcessInput,
  ): Promise<KillResult> {
    const pid = Number(input.processId);
    if (!Number.isInteger(pid)) {
      throw new Error(`PID PostgreSQL invalido: ${input.processId}`);
    }

    const session = await this.openConnection(connection);
    try {
      const snapshot = await session.client.query<{ query: string | null }>(
        'SELECT query FROM pg_stat_activity WHERE pid = $1',
        [pid],
      );
      const querySnippet = snapshot.rows[0]?.query ?? undefined;

      const fn =
        input.mode === 'query' ? 'pg_cancel_backend' : 'pg_terminate_backend';
      const killed = await session.client.query<{ ok: boolean }>(
        `SELECT ${fn}($1) AS ok`,
        [pid],
      );
      const ok = killed.rows[0]?.ok === true;

      return {
        ok,
        engine: connection.engine as KillResult['engine'],
        processId: input.processId,
        mode: input.mode,
        querySnippet,
        message: ok
          ? input.mode === 'query'
            ? `Query do pid ${pid} cancelada (pg_cancel_backend).`
            : `Backend do pid ${pid} encerrado (pg_terminate_backend).`
          : `Nenhum backend ativo encontrado para o pid ${pid}.`,
      };
    } finally {
      await session.dispose();
    }
  }

  private async openConnection(
    connection: DatabaseConnection,
  ): Promise<PgSession> {
    const tunnel =
      connection.transport === ConnectionTransport.SSH_TUNNEL
        ? await this.sshTunnel.open(connection)
        : undefined;

    const password = this.secrets.resolve(
      connection.auth.credentials.password,
      `senha PostgreSQL de ${connection.id}`,
    );

    const config: ClientConfig = {
      host: tunnel ? tunnel.host : connection.host,
      port: tunnel ? tunnel.port : connection.port,
      user: connection.username,
      password,
      database: connection.database,
      ssl: this.buildSsl(connection),
      connectionTimeoutMillis: 10_000,
    };

    const client = new Client(config);
    try {
      await client.connect();
    } catch (error) {
      if (tunnel) {
        await tunnel.close();
      }
      throw error;
    }
    return {
      client,
      dispose: async () => {
        await client.end();
        if (tunnel) {
          await tunnel.close();
        }
      },
    };
  }

  private buildSsl(connection: DatabaseConnection): ClientConfig['ssl'] {
    const ssl = connection.auth.ssl;
    if (!ssl?.enabled) {
      return undefined;
    }
    const ca = this.secrets.resolveOptional(
      ssl.caCert,
      `CA cert PostgreSQL de ${connection.id}`,
    );
    return {
      rejectUnauthorized: ssl.rejectUnauthorized ?? true,
      ...(ca ? { ca } : {}),
    };
  }

  private mapProcess(
    connection: DatabaseConnection,
    row: ActivityRow,
  ): DbProcess {
    const rawState = (row.state ?? '').toLowerCase();

    let state: ProcessState;
    if (rawState === 'active') {
      state = row.wait_event ? ProcessState.WAITING : ProcessState.RUNNING;
    } else if (rawState.startsWith('idle')) {
      state = ProcessState.IDLE;
    } else {
      state = ProcessState.RUNNING;
    }

    const duration =
      row.duration_seconds === null ? 0 : Number(row.duration_seconds);

    return {
      id: String(row.pid),
      engine: connection.engine,
      connectionId: connection.id,
      user: row.usename ?? 'unknown',
      database: row.datname ?? connection.database,
      host: row.client_addr ?? 'local',
      state,
      durationSeconds: Number.isFinite(duration) ? duration : 0,
      sql: row.query ?? '',
      waitInfo: row.wait_event ?? undefined,
      sessionType: rawState === 'active' ? 'query' : 'session',
    };
  }
}
