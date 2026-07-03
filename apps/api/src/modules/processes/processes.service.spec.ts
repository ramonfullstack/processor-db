import {
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ConnectionPermission,
  ConnectionTransport,
  CredentialSource,
  DatabaseConnection,
  DatabaseEngine,
  DbProcess,
  ProcessState,
} from '@dbpm/shared/domain';
import { ProcessesService } from './processes.service';

function connection(id: string, engine: DatabaseEngine): DatabaseConnection {
  return {
    id,
    name: id,
    engine,
    host: 'h',
    port: 1,
    database: 'd',
    username: 'u',
    transport: ConnectionTransport.DIRECT,
    auth: {
      method: 'username-password',
      credentials: {
        type: 'password',
        password: { source: CredentialSource.INLINE, encrypted: true, ciphertext: 'x' },
      },
      transportConfig: { mode: ConnectionTransport.DIRECT },
    },
    permissions: [ConnectionPermission.KILL_QUERY],
    createdAt: new Date().toISOString(),
  };
}

function proc(id: string, connectionId: string): DbProcess {
  return {
    id,
    engine: DatabaseEngine.MYSQL,
    connectionId,
    user: 'u',
    database: 'd',
    host: 'h',
    state: ProcessState.RUNNING,
    durationSeconds: 5,
    sql: 'SELECT 1',
    sessionType: 'query',
  };
}

describe('ProcessesService', () => {
  const conns = [
    connection('good', DatabaseEngine.MYSQL),
    connection('bad', DatabaseEngine.POSTGRES),
  ];
  let connectionsService: { listConnections: jest.Mock };
  let goodAdapter: { listProcesses: jest.Mock; killProcess: jest.Mock };
  let badAdapter: { listProcesses: jest.Mock };
  let registry: { get: jest.Mock };
  let audit: { record: jest.Mock };
  let service: ProcessesService;

  beforeEach(() => {
    connectionsService = { listConnections: jest.fn(() => conns) };
    goodAdapter = {
      listProcesses: jest.fn().mockResolvedValue([proc('1', 'good')]),
      killProcess: jest.fn().mockResolvedValue({
        ok: true,
        engine: DatabaseEngine.MYSQL,
        processId: '1',
        mode: 'query',
        message: 'ok',
        querySnippet: 'SELECT 1',
      }),
    };
    badAdapter = {
      listProcesses: jest.fn().mockRejectedValue(new Error('inacessivel')),
    };
    registry = {
      get: jest.fn((engine: DatabaseEngine) =>
        engine === DatabaseEngine.MYSQL ? goodAdapter : badAdapter,
      ),
    };
    audit = { record: jest.fn() };
    service = new ProcessesService(
      connectionsService as never,
      registry as never,
      audit as never,
    );
  });

  it('na visao consolidada, uma conexao inacessivel nao derruba as demais', async () => {
    const result = await service.listProcesses();
    expect(result).toHaveLength(1);
    expect(result[0].connectionId).toBe('good');
    // Risco anexado.
    expect(result[0].risk).toBeDefined();
  });

  it('devolve 503 legivel quando uma conexao especifica falha', async () => {
    await expect(service.listProcesses('bad')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    // Mensagem inclui nome/host e o detalhe original.
    await expect(service.listProcesses('bad')).rejects.toThrow(/inacessivel/);
  });

  it('lanca NotFound para connectionId desconhecido', async () => {
    await expect(service.listProcesses('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('killProcess registra auditoria e retorna resultado', async () => {
    const result = await service.killProcess({
      connectionId: 'good',
      processId: '1',
      mode: 'query',
      reason: 'motivo',
      requestedBy: 'tester',
    });
    expect(result.ok).toBe(true);
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      actor: 'tester',
      connectionId: 'good',
      processId: '1',
      reason: 'motivo',
    });
  });

  it('killProcess lanca NotFound para conexao inexistente', async () => {
    await expect(
      service.killProcess({
        connectionId: 'nope',
        processId: '1',
        mode: 'query',
        reason: 'r',
        requestedBy: 't',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
