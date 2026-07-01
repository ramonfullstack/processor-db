import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  AuditEntry,
  DbProcess,
  KillProcessInput,
  KillResult,
  assessProcessRisk,
} from '@dbpm/shared/domain';
import { AuditService } from '../audit/audit.service';
import { ConnectionsService } from '../connections/connections.service';
import { AdapterRegistry } from './services/adapter.registry';

@Injectable()
export class ProcessesService {
  constructor(
    private readonly connectionsService: ConnectionsService,
    private readonly adapterRegistry: AdapterRegistry,
    private readonly auditService: AuditService,
  ) {}

  async listProcesses(connectionId?: string): Promise<DbProcess[]> {
    const connections = this.connectionsService.listConnections();
    const selectedConnections = connectionId
      ? connections.filter((connection) => connection.id === connectionId)
      : connections;

    if (connectionId && selectedConnections.length === 0) {
      throw new NotFoundException(`Connection ${connectionId} not found`);
    }

    const results = await Promise.all(
      selectedConnections.map(async (connection) => {
        const adapter = this.adapterRegistry.get(connection.engine);
        return adapter.listProcesses(connection);
      }),
    );

    return results.flat().map((process) => ({
      ...process,
      risk: assessProcessRisk(process),
    }));
  }

  async killProcess(input: KillProcessInput): Promise<KillResult> {
    const connection = this.connectionsService
      .listConnections()
      .find((item) => item.id === input.connectionId);

    if (!connection) {
      throw new NotFoundException(`Connection ${input.connectionId} not found`);
    }

    const adapter = this.adapterRegistry.get(connection.engine);
    const result = await adapter.killProcess(connection, input);

    const auditEntry: AuditEntry = {
      id: `${input.connectionId}:${input.processId}:${Date.now()}`,
      action:
        input.mode === 'query' ? AuditAction.KILL_QUERY : AuditAction.KILL_SESSION,
      actor: input.requestedBy,
      connectionId: input.connectionId,
      processId: input.processId,
      reason: input.reason,
      querySnippet: result.querySnippet,
      occurredAt: new Date().toISOString(),
    };

    this.auditService.record(auditEntry);
    return result;
  }
}
