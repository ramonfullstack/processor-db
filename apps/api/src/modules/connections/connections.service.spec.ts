import { NotFoundException } from '@nestjs/common';
import {
  ConnectionPermission,
  ConnectionTransport,
  CredentialSource,
  CreateConnectionInput,
  DatabaseConnection,
  DatabaseEngine,
} from '@dbpm/shared/domain';
import { EncryptionService } from '../secrets/encryption.service';
import { SecretResolverService } from '../secrets/secret-resolver.service';
import { ConnectionsRepository } from './connections.repository';
import { ConnectionsService } from './connections.service';

function baseInput(
  overrides: Partial<CreateConnectionInput> = {},
): CreateConnectionInput {
  return {
    name: 'Local MySQL',
    engine: DatabaseEngine.MYSQL,
    host: '127.0.0.1',
    port: 3306,
    database: 'app',
    username: 'root',
    password: 'secret',
    permissions: [ConnectionPermission.READ_ONLY],
    transport: ConnectionTransport.DIRECT,
    ...overrides,
  };
}

describe('ConnectionsService', () => {
  let store: Map<string, DatabaseConnection>;
  let repo: jest.Mocked<
    Pick<ConnectionsRepository, 'all' | 'get' | 'insert' | 'update' | 'delete'>
  >;
  let encryption: EncryptionService;
  let resolver: SecretResolverService;
  let registry: { get: jest.Mock };
  let service: ConnectionsService;

  beforeAll(() => {
    process.env.DBPM_ENCRYPTION_KEY = 'c'.repeat(64);
  });

  beforeEach(() => {
    store = new Map();
    repo = {
      all: jest.fn(() => [...store.values()]),
      get: jest.fn((id: string) => store.get(id)),
      insert: jest.fn((c: DatabaseConnection) => {
        store.set(c.id, c);
      }),
      update: jest.fn((c: DatabaseConnection) => {
        if (!store.has(c.id)) return false;
        store.set(c.id, c);
        return true;
      }),
      delete: jest.fn((id: string) => store.delete(id)),
    };
    encryption = new EncryptionService();
    resolver = new SecretResolverService(encryption);
    registry = { get: jest.fn() };
    service = new ConnectionsService(
      repo as unknown as ConnectionsRepository,
      encryption,
      registry as never,
    );
  });

  it('cria conexao direta cifrando a senha inline e decifravel de volta', () => {
    const result = service.createConnection(baseInput());

    // Retorno pela API vem redigido.
    const returnedPwd = result.auth.credentials.password;
    expect(returnedPwd.source).toBe(CredentialSource.INLINE);
    if (returnedPwd.source === CredentialSource.INLINE) {
      expect(returnedPwd.ciphertext).toBe('');
    }

    // Persistido guarda o ciphertext real, que decifra para a senha original.
    const stored = repo.insert.mock.calls[0][0];
    const storedPwd = stored.auth.credentials.password;
    expect(storedPwd.source).toBe(CredentialSource.INLINE);
    if (storedPwd.source === CredentialSource.INLINE) {
      expect(storedPwd.ciphertext).not.toBe('');
      expect(resolver.resolve(storedPwd, 'pwd')).toBe('secret');
    }
    expect(stored.id).toMatch(/^local-mysql-[0-9a-f]{6}$/);
  });

  it('monta SSL quando informado', () => {
    const result = service.createConnection(
      baseInput({ ssl: { enabled: true, rejectUnauthorized: false } }),
    );
    expect(result.auth.ssl).toMatchObject({
      enabled: true,
      rejectUnauthorized: false,
    });
  });

  it('mapeia SSH por chave (privateKey + passphrase cifrados)', () => {
    service.createConnection(
      baseInput({
        engine: DatabaseEngine.POSTGRES,
        transport: ConnectionTransport.SSH_TUNNEL,
        ssh: {
          bastionHost: 'bastion',
          bastionPort: 22,
          bastionUser: 'obs',
          authMethod: 'key',
          privateKey: 'PEM-KEY',
          passphrase: 'pp',
        },
      }),
    );
    const stored = repo.insert.mock.calls[0][0];
    expect(stored.auth.transportConfig.mode).toBe(ConnectionTransport.SSH_TUNNEL);
    if (stored.auth.transportConfig.mode === ConnectionTransport.SSH_TUNNEL) {
      const ssh = stored.auth.transportConfig.ssh;
      expect(ssh.privateKey).toBeDefined();
      expect(resolver.resolve(ssh.privateKey!, 'k')).toBe('PEM-KEY');
      expect(resolver.resolve(ssh.passphrase!, 'p')).toBe('pp');
      expect(ssh.password).toBeUndefined();
    }
  });

  it('mapeia SSH por senha (password cifrado, sem privateKey)', () => {
    service.createConnection(
      baseInput({
        transport: ConnectionTransport.SSH_TUNNEL,
        ssh: {
          bastionHost: 'bastion',
          bastionPort: 22,
          bastionUser: 'obs',
          authMethod: 'password',
          password: 'bastion-pwd',
        },
      }),
    );
    const stored = repo.insert.mock.calls[0][0];
    if (stored.auth.transportConfig.mode === ConnectionTransport.SSH_TUNNEL) {
      const ssh = stored.auth.transportConfig.ssh;
      expect(ssh.privateKey).toBeUndefined();
      expect(resolver.resolve(ssh.password!, 'p')).toBe('bastion-pwd');
    }
  });

  it('lanca quando transport ssh-tunnel sem config ssh', () => {
    expect(() =>
      service.createConnection(
        baseInput({ transport: ConnectionTransport.SSH_TUNNEL }),
      ),
    ).toThrow(/requer configuracao ssh/);
  });

  it('listPublicConnections redige ciphertext', () => {
    service.createConnection(baseInput());
    const list = service.listPublicConnections();
    const pwd = list[0].auth.credentials.password;
    if (pwd.source === CredentialSource.INLINE) {
      expect(pwd.ciphertext).toBe('');
    }
  });

  it('getConnectionOrThrow lanca NotFound para id inexistente', () => {
    expect(() => service.getConnectionOrThrow('nope')).toThrow(NotFoundException);
  });

  it('deleteConnection lanca NotFound quando nao remove nada', () => {
    expect(() => service.deleteConnection('nope')).toThrow(NotFoundException);
  });

  it('testConnection delega ao adapter e retorna ok', async () => {
    const created = service.createConnection(baseInput());
    registry.get.mockReturnValue({ testConnection: jest.fn().mockResolvedValue(true) });
    const result = await service.testConnection(created.id);
    expect(result.ok).toBe(true);
  });

  it('testConnection captura erro do adapter', async () => {
    const created = service.createConnection(baseInput());
    registry.get.mockReturnValue({
      testConnection: jest.fn().mockRejectedValue(new Error('sem rota')),
    });
    const result = await service.testConnection(created.id);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/sem rota/);
  });

  it('updateConnection preserva id/createdAt e atualiza campos', () => {
    const created = service.createConnection(baseInput());
    const updated = service.updateConnection(
      created.id,
      baseInput({ host: '10.0.0.9', port: 3307, name: 'Renomeada' }),
    );
    expect(updated.id).toBe(created.id);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.host).toBe('10.0.0.9');
    expect(updated.port).toBe(3307);
    expect(updated.name).toBe('Renomeada');
  });

  it('updateConnection sem senha mantem a senha existente cifrada', () => {
    const created = service.createConnection(baseInput({ password: 'orig' }));
    service.updateConnection(
      created.id,
      baseInput({ password: undefined, host: 'novo-host' }),
    );
    const stored = store.get(created.id)!;
    const pwd = stored.auth.credentials.password;
    expect(pwd.source).toBe(CredentialSource.INLINE);
    if (pwd.source === CredentialSource.INLINE) {
      expect(resolver.resolve(pwd, 'p')).toBe('orig');
    }
    expect(stored.host).toBe('novo-host');
  });

  it('updateConnection com nova senha re-cifra', () => {
    const created = service.createConnection(baseInput({ password: 'orig' }));
    service.updateConnection(created.id, baseInput({ password: 'nova' }));
    const pwd = store.get(created.id)!.auth.credentials.password;
    if (pwd.source === CredentialSource.INLINE) {
      expect(resolver.resolve(pwd, 'p')).toBe('nova');
    }
  });

  it('updateConnection lanca NotFound para id inexistente', () => {
    expect(() => service.updateConnection('nope', baseInput())).toThrow(
      NotFoundException,
    );
  });
});
