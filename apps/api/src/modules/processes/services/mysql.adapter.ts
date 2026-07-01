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
export class MySqlAdapter implements DatabaseProcessAdapter {
  async testConnection(): Promise<boolean> {
    return true;
  }

  async listProcesses(connection: DatabaseConnection): Promise<DbProcess[]> {
    return [
      {
        id: '90210',
        engine: connection.engine,
        connectionId: connection.id,
        user: 'report_user',
        database: 'erp',
        host: '10.0.0.24',
        state: ProcessState.RUNNING,
        durationSeconds: 743,
        sql: 'SELECT * FROM orders o JOIN customers c ON c.id = o.customer_id',
        waitInfo: 'Sending data',
        sessionType: 'query',
      },
      {
        id: '90211',
        engine: connection.engine,
        connectionId: connection.id,
        user: 'app',
        database: 'erp',
        host: '10.0.0.88',
        state: ProcessState.IDLE,
        durationSeconds: 1822,
        sql: 'Sleep',
        waitInfo: 'idle connection',
        sessionType: 'session',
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
      querySnippet: 'SELECT * FROM orders o JOIN customers c ON c.id = o.customer_id',
      message: `MySQL KILL prepared for process ${input.processId}`,
    };
  }
}
