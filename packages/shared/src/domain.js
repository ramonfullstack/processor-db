"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditAction = exports.ProcessRisk = exports.ProcessState = exports.CredentialSource = exports.ConnectionTransport = exports.ConnectionPermission = exports.DatabaseEngine = void 0;
exports.assessProcessRisk = assessProcessRisk;
exports.parseConnectionString = parseConnectionString;
exports.summarizeProcessMetrics = summarizeProcessMetrics;
var DatabaseEngine;
(function (DatabaseEngine) {
    DatabaseEngine["MYSQL"] = "mysql";
    DatabaseEngine["POSTGRES"] = "postgres";
})(DatabaseEngine || (exports.DatabaseEngine = DatabaseEngine = {}));
var ConnectionPermission;
(function (ConnectionPermission) {
    ConnectionPermission["READ_ONLY"] = "read-only";
    ConnectionPermission["KILL_QUERY"] = "can-kill-query";
    ConnectionPermission["KILL_SESSION"] = "can-kill-session";
})(ConnectionPermission || (exports.ConnectionPermission = ConnectionPermission = {}));
var ConnectionTransport;
(function (ConnectionTransport) {
    ConnectionTransport["DIRECT"] = "direct";
    ConnectionTransport["SSH_TUNNEL"] = "ssh-tunnel";
})(ConnectionTransport || (exports.ConnectionTransport = ConnectionTransport = {}));
var CredentialSource;
(function (CredentialSource) {
    CredentialSource["INLINE"] = "inline";
    CredentialSource["SECRET_REF"] = "secret-ref";
})(CredentialSource || (exports.CredentialSource = CredentialSource = {}));
var ProcessState;
(function (ProcessState) {
    ProcessState["RUNNING"] = "running";
    ProcessState["WAITING"] = "waiting";
    ProcessState["IDLE"] = "idle";
})(ProcessState || (exports.ProcessState = ProcessState = {}));
var ProcessRisk;
(function (ProcessRisk) {
    ProcessRisk["LOW"] = "low";
    ProcessRisk["MEDIUM"] = "medium";
    ProcessRisk["HIGH"] = "high";
    ProcessRisk["CRITICAL"] = "critical";
})(ProcessRisk || (exports.ProcessRisk = ProcessRisk = {}));
var AuditAction;
(function (AuditAction) {
    AuditAction["KILL_QUERY"] = "kill-query";
    AuditAction["KILL_SESSION"] = "kill-session";
})(AuditAction || (exports.AuditAction = AuditAction = {}));
function assessProcessRisk(process) {
    const sql = process.sql.toLowerCase();
    const wait = (process.waitInfo ?? '').toLowerCase();
    if (sql.includes('system') ||
        sql.includes('replication') ||
        process.user.toLowerCase().includes('admin')) {
        return ProcessRisk.CRITICAL;
    }
    if (sql.includes('alter table') ||
        sql.includes('migration') ||
        wait.includes('lock')) {
        return ProcessRisk.HIGH;
    }
    if (process.state === ProcessState.IDLE || sql.includes('idle')) {
        return ProcessRisk.MEDIUM;
    }
    return ProcessRisk.LOW;
}
function parseConnectionString(raw) {
    const trimmed = raw.trim();
    if (!trimmed) {
        throw new Error('Connection string vazia.');
    }
    let url;
    try {
        url = new URL(trimmed);
    }
    catch {
        throw new Error('Connection string invalida.');
    }
    const scheme = url.protocol.replace(/:$/, '').toLowerCase();
    let engine;
    let defaultPort;
    if (scheme === 'mysql') {
        engine = DatabaseEngine.MYSQL;
        defaultPort = 3306;
    }
    else if (scheme === 'postgres' || scheme === 'postgresql') {
        engine = DatabaseEngine.POSTGRES;
        defaultPort = 5432;
    }
    else {
        throw new Error(`Scheme "${scheme}" nao suportado. Use mysql:// ou postgres://.`);
    }
    const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
    const sslMode = (url.searchParams.get('sslmode') ?? '').toLowerCase();
    const sslFlag = (url.searchParams.get('ssl') ?? '').toLowerCase();
    const sslEnabled = (sslMode !== '' && sslMode !== 'disable') ||
        sslFlag === 'true' ||
        sslFlag === '1' ||
        sslFlag === 'require';
    const result = {
        engine,
        host: url.hostname || 'localhost',
        port: url.port ? Number(url.port) : defaultPort,
        database: database || undefined,
        username: url.username ? decodeURIComponent(url.username) : undefined,
        password: url.password ? decodeURIComponent(url.password) : undefined,
        transport: ConnectionTransport.DIRECT,
    };
    if (sslEnabled) {
        result.ssl = { enabled: true };
    }
    return result;
}
function summarizeProcessMetrics(processes) {
    return {
        activeConnections: processes.length,
        longRunningQueries: processes.filter((item) => item.durationSeconds >= 120).length,
        lockedProcesses: processes.filter((item) => (item.waitInfo ?? '').toLowerCase().includes('lock')).length,
        idleConnections: processes.filter((item) => item.state === ProcessState.IDLE)
            .length,
        criticalProcesses: processes.filter((item) => (item.risk ?? assessProcessRisk(item)) === ProcessRisk.CRITICAL).length,
    };
}
