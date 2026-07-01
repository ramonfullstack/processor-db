export enum DatabaseEngine {
  MYSQL = 'mysql',
  POSTGRES = 'postgres',
}

export enum ConnectionPermission {
  READ_ONLY = 'read-only',
  KILL_QUERY = 'can-kill-query',
  KILL_SESSION = 'can-kill-session',
}

export enum ProcessState {
  RUNNING = 'running',
  WAITING = 'waiting',
  IDLE = 'idle',
}

export enum ProcessRisk {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AuditAction {
  KILL_QUERY = 'kill-query',
  KILL_SESSION = 'kill-session',
}

export interface DatabaseConnection {
  id: string;
  name: string;
  engine: DatabaseEngine;
  host: string;
  database: string;
  permissions: ConnectionPermission[];
  createdAt: string;
}

export interface DbProcess {
  id: string;
  engine: DatabaseEngine | 'mysql' | 'postgres';
  connectionId: string;
  user: string;
  database: string;
  host: string;
  state: ProcessState;
  durationSeconds: number;
  sql: string;
  waitInfo?: string;
  cpuPercent?: number;
  memoryMb?: number;
  sessionType: 'query' | 'session';
  risk?: ProcessRisk;
}

export interface KillProcessInput {
  connectionId: string;
  processId: string;
  mode: 'query' | 'session';
  reason: string;
  requestedBy: string;
}

export interface KillResult {
  ok: boolean;
  engine: DatabaseEngine;
  processId: string;
  mode: 'query' | 'session';
  querySnippet?: string;
  message: string;
}

export interface AuditEntry {
  id: string;
  action: AuditAction;
  actor: string;
  connectionId: string;
  processId: string;
  reason: string;
  querySnippet?: string;
  occurredAt: string;
}

export interface ProcessSummaryMetrics {
  activeConnections: number;
  longRunningQueries: number;
  lockedProcesses: number;
  idleConnections: number;
  criticalProcesses: number;
}

export interface DatabaseProcessAdapter {
  testConnection(connection?: DatabaseConnection): Promise<boolean>;
  listProcesses(connection: DatabaseConnection): Promise<DbProcess[]>;
  killProcess(
    connection: DatabaseConnection,
    input: KillProcessInput,
  ): Promise<KillResult>;
}

export function assessProcessRisk(process: DbProcess): ProcessRisk {
  const sql = process.sql.toLowerCase();
  const wait = (process.waitInfo ?? '').toLowerCase();

  if (
    sql.includes('system') ||
    sql.includes('replication') ||
    process.user.toLowerCase().includes('admin')
  ) {
    return ProcessRisk.CRITICAL;
  }

  if (
    sql.includes('alter table') ||
    sql.includes('migration') ||
    wait.includes('lock')
  ) {
    return ProcessRisk.HIGH;
  }

  if (process.state === ProcessState.IDLE || sql.includes('idle')) {
    return ProcessRisk.MEDIUM;
  }

  return ProcessRisk.LOW;
}

export function summarizeProcessMetrics(
  processes: DbProcess[],
): ProcessSummaryMetrics {
  return {
    activeConnections: processes.length,
    longRunningQueries: processes.filter((item) => item.durationSeconds >= 120).length,
    lockedProcesses: processes.filter((item) =>
      (item.waitInfo ?? '').toLowerCase().includes('lock'),
    ).length,
    idleConnections: processes.filter((item) => item.state === ProcessState.IDLE)
      .length,
    criticalProcesses: processes.filter(
      (item) => (item.risk ?? assessProcessRisk(item)) === ProcessRisk.CRITICAL,
    ).length,
  };
}
