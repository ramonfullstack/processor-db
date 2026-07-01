export enum DatabaseEngine {
  MYSQL = 'mysql',
  POSTGRES = 'postgres',
}

export enum ConnectionPermission {
  READ_ONLY = 'read-only',
  KILL_QUERY = 'can-kill-query',
  KILL_SESSION = 'can-kill-session',
}

export enum ConnectionTransport {
  DIRECT = 'direct',
  SSH_TUNNEL = 'ssh-tunnel',
}

export enum CredentialSource {
  INLINE = 'inline',
  SECRET_REF = 'secret-ref',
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
  port: number;
  database: string;
  username: string;
  transport: ConnectionTransport;
  auth: DatabaseAuthConfig;
  permissions: ConnectionPermission[];
  createdAt: string;
}

export interface SecretRef {
  provider: 'env' | 'vault' | 'aws-secrets-manager' | 'azure-key-vault';
  key: string;
}

export interface InlineSecretMetadata {
  source: CredentialSource.INLINE;
  encrypted: true;
  fingerprint?: string;
}

export interface SecretRefMetadata {
  source: CredentialSource.SECRET_REF;
  secretRef: SecretRef;
}

export type SecretMetadata = InlineSecretMetadata | SecretRefMetadata;

export interface PasswordAuthConfig {
  type: 'password';
  password: SecretMetadata;
}

export interface SshTunnelConfig {
  enabled: true;
  bastionHost: string;
  bastionPort: number;
  bastionUser: string;
  privateKey: SecretMetadata;
  passphrase?: SecretMetadata;
  localBindPort?: number;
}

export interface DirectTransportConfig {
  mode: ConnectionTransport.DIRECT;
}

export interface SshTransportConfig {
  mode: ConnectionTransport.SSH_TUNNEL;
  ssh: SshTunnelConfig;
}

export type DatabaseTransportConfig =
  | DirectTransportConfig
  | SshTransportConfig;

export interface DatabaseAuthConfig {
  method: 'username-password';
  credentials: PasswordAuthConfig;
  ssl?: {
    enabled: boolean;
    rejectUnauthorized?: boolean;
    caCert?: SecretMetadata;
    clientCert?: SecretMetadata;
    clientKey?: SecretMetadata;
  };
  transportConfig: DatabaseTransportConfig;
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

export interface CreateConnectionInput {
  name: string;
  engine: DatabaseEngine;
  host: string;
  port: number;
  database: string;
  username: string;
  transport: ConnectionTransport;
  auth: DatabaseAuthConfig;
  permissions: ConnectionPermission[];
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
