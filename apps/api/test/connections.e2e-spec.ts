import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { CredentialSource, DatabaseConnection } from '@dbpm/shared/domain';
import { ConnectionsController } from '../src/modules/connections/connections.controller';
import { ConnectionsRepository } from '../src/modules/connections/connections.repository';
import { ConnectionsService } from '../src/modules/connections/connections.service';
import { AdapterRegistry } from '../src/modules/processes/services/adapter.registry';
import { EncryptionService } from '../src/modules/secrets/encryption.service';

describe('Connections (e2e)', () => {
  let app: INestApplication;
  let store: Map<string, DatabaseConnection>;
  const testConnectionMock = jest.fn();

  beforeAll(async () => {
    process.env.DBPM_ENCRYPTION_KEY = 'd'.repeat(64);
    store = new Map();

    const fakeRepo: Partial<ConnectionsRepository> = {
      all: () => [...store.values()],
      get: (id: string) => store.get(id),
      insert: (c: DatabaseConnection) => {
        store.set(c.id, c);
      },
      update: (c: DatabaseConnection) => {
        if (!store.has(c.id)) return false;
        store.set(c.id, c);
        return true;
      },
      delete: (id: string) => store.delete(id),
    };
    const fakeRegistry: Partial<AdapterRegistry> = {
      get: () => ({ testConnection: testConnectionMock } as never),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [ConnectionsController],
      providers: [
        ConnectionsService,
        EncryptionService,
        { provide: ConnectionsRepository, useValue: fakeRepo },
        { provide: AdapterRegistry, useValue: fakeRegistry },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const validBody = {
    name: 'Local MySQL',
    engine: 'mysql',
    host: '127.0.0.1',
    port: 3306,
    database: 'app',
    username: 'root',
    password: 'secret',
    permissions: ['read-only', 'can-kill-query'],
    transport: 'direct',
  };

  let createdId: string;

  it('POST /connections cria e devolve senha redigida', async () => {
    const res = await request(app.getHttpServer())
      .post('/connections')
      .send(validBody)
      .expect(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.auth.credentials.password.source).toBe(CredentialSource.INLINE);
    expect(res.body.auth.credentials.password.ciphertext).toBe('');
    createdId = res.body.id;
  });

  it('GET /connections lista a conexao criada', async () => {
    const res = await request(app.getHttpServer()).get('/connections').expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].id).toBe(createdId);
  });

  it('POST /connections rejeita engine invalido (400)', async () => {
    await request(app.getHttpServer())
      .post('/connections')
      .send({ ...validBody, engine: 'oracle' })
      .expect(400);
  });

  it('POST /connections rejeita campo desconhecido (400)', async () => {
    await request(app.getHttpServer())
      .post('/connections')
      .send({ ...validBody, evil: 'x' })
      .expect(400);
  });

  it('PUT /connections/:id atualiza mantendo id e redigindo senha', async () => {
    const res = await request(app.getHttpServer())
      .put(`/connections/${createdId}`)
      .send({ ...validBody, host: '10.9.9.9', port: 3399 })
      .expect(200);
    expect(res.body.id).toBe(createdId);
    expect(res.body.host).toBe('10.9.9.9');
    expect(res.body.port).toBe(3399);
    expect(res.body.auth.credentials.password.ciphertext).toBe('');
  });

  it('PUT /connections/:id inexistente retorna 404', async () => {
    await request(app.getHttpServer())
      .put('/connections/nope')
      .send(validBody)
      .expect(404);
  });

  it('POST /connections/:id/test delega ao adapter', async () => {
    testConnectionMock.mockResolvedValueOnce(true);
    const res = await request(app.getHttpServer())
      .post(`/connections/${createdId}/test`)
      .expect(200);
    expect(res.body.ok).toBe(true);
  });

  it('DELETE /connections/:id remove (204) e some da listagem', async () => {
    await request(app.getHttpServer())
      .delete(`/connections/${createdId}`)
      .expect(204);
    const res = await request(app.getHttpServer()).get('/connections').expect(200);
    expect(res.body).toHaveLength(0);
  });

  it('DELETE /connections/:id inexistente retorna 404', async () => {
    await request(app.getHttpServer()).delete('/connections/nope').expect(404);
  });
});
