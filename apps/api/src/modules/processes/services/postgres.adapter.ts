import { Injectable } from '@nestjs/common';
import {
  DatabaseConnection,
  DatabaseProcessAdapter,
  DbProcess,
  KillProcessInput,
  KillResult,
  ProcessState,
} from '@dbpm/shared/domain';

@Injectable()
export class PostgresAdapter implements DatabaseProcessAdapter {
  async testConnection(): Promise<boolean> {
    return true;
  }

  async listProcesses(connection: DatabaseConnection): Promise<DbProcess[]> {
    return [
      {
        id: '31244',
        engine: connection.engine,
        connectionId: connection.id,
        user: 'migration_user',
        database: 'app',
        host: '10.0.1.15',
        state: ProcessState.RUNNING,
        durationSeconds: 108,
        sql: 'ALTER TABLE invoices ADD COLUMN external_id text',
        waitInfo: 'relation lock',
        sessionType: 'session',
      },
      {
        id: '31251',
        engine: connection.engine,
        connectionId: connection.id,
        user: 'api',
        database: 'app',
        host: '10.0.1.77',
        state: ProcessState.WAITING,
        durationSeconds: 482,
        sql: 'UPDATE payments SET status = $1 WHERE id = $2',
        waitInfo: 'blocked by xid lock',
        sessionType: 'query',
      },
    ];
  }

  async killProcess(
    connection: DatabaseConnection,
    input: KillProcessInput,
  ): Promise<KillResult> {
    return {
      ok: true,
      engine: connection.engine,
      processId: input.processId,
      mode: input.mode,
      querySnippet: 'UPDATE payments SET status = $1 WHERE id = $2',
      message: `PostgreSQL terminate prepared for pid ${input.processId}`,
    };
  }
}
