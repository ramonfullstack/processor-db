import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  ConnectionTransport,
  CreateConnectionInput,
  CredentialSource,
  DatabaseAuthConfig,
  DatabaseConnection,
  InlineSecretMetadata,
  SecretMetadata,
} from '@dbpm/shared/domain';
import { EncryptionService } from '../secrets/encryption.service';
import { AdapterRegistry } from '../processes/services/adapter.registry';
import { ConnectionsRepository } from './connections.repository';

@Injectable()
export class ConnectionsService {
  private readonly logger = new Logger(ConnectionsService.name);

  constructor(
    private readonly repository: ConnectionsRepository,
    private readonly encryption: EncryptionService,
    private readonly adapterRegistry: AdapterRegistry,
  ) {}

  /** Uso interno (adapters): retorna a conexao com segredos cifrados intactos. */
  listConnections(): DatabaseConnection[] {
    return this.repository.all();
  }

  getConnectionOrThrow(id: string): DatabaseConnection {
    const connection = this.repository.get(id);
    if (!connection) {
      throw new NotFoundException(`Connection ${id} not found`);
    }
    return connection;
  }

  /** Uso pela API HTTP: nunca expoe ciphertext de segredos. */
  listPublicConnections(): DatabaseConnection[] {
    return this.repository.all().map((connection) => this.redact(connection));
  }

  createConnection(input: CreateConnectionInput): DatabaseConnection {
    const connection = this.buildConnection(input);
    this.repository.insert(connection);
    this.logger.log(`Conexao ${connection.id} (${connection.engine}) cadastrada.`);
    return this.redact(connection);
  }

  updateConnection(
    id: string,
    input: CreateConnectionInput,
  ): DatabaseConnection {
    const existing = this.getConnectionOrThrow(id);
    // Segredos em branco no input sao preservados a partir do existente.
    const connection = this.buildConnection(input, existing);
    connection.id = existing.id;
    connection.createdAt = existing.createdAt;
    if (!this.repository.update(connection)) {
      throw new NotFoundException(`Connection ${id} not found`);
    }
    this.logger.log(`Conexao ${connection.id} (${connection.engine}) atualizada.`);
    return this.redact(connection);
  }

  deleteConnection(id: string): void {
    if (!this.repository.delete(id)) {
      throw new NotFoundException(`Connection ${id} not found`);
    }
  }

  async testConnection(id: string): Promise<{ ok: boolean; message: string }> {
    const connection = this.getConnectionOrThrow(id);
    const adapter = this.adapterRegistry.get(connection.engine);
    try {
      const ok = await adapter.testConnection(connection);
      return {
        ok,
        message: ok ? 'Conexao estabelecida com sucesso.' : 'Conexao falhou.',
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private buildConnection(
    input: CreateConnectionInput,
    existing?: DatabaseConnection,
  ): DatabaseConnection {
    if (
      input.transport === ConnectionTransport.SSH_TUNNEL &&
      !input.ssh
    ) {
      throw new Error('transport ssh-tunnel requer configuracao ssh.');
    }

    const existingSsh =
      existing?.auth.transportConfig.mode === ConnectionTransport.SSH_TUNNEL
        ? existing.auth.transportConfig.ssh
        : undefined;

    // Senha: obrigatoria; em branco no update mantem a existente.
    const password: SecretMetadata =
      this.secretForWrite(input.password, existing?.auth.credentials.password) ??
      this.inlineSecret('');

    const caCert = this.secretForWrite(
      input.ssl?.caCert,
      existing?.auth.ssl?.caCert,
    );

    const auth: DatabaseAuthConfig = {
      method: 'username-password',
      credentials: { type: 'password', password },
      ...(input.ssl?.enabled
        ? {
            ssl: {
              enabled: true,
              rejectUnauthorized: input.ssl.rejectUnauthorized ?? true,
              ...(caCert ? { caCert } : {}),
            },
          }
        : {}),
      transportConfig:
        input.transport === ConnectionTransport.SSH_TUNNEL && input.ssh
          ? {
              mode: ConnectionTransport.SSH_TUNNEL,
              ssh: {
                enabled: true,
                bastionHost: input.ssh.bastionHost,
                bastionPort: input.ssh.bastionPort,
                bastionUser: input.ssh.bastionUser,
                ...(input.ssh.authMethod === 'key'
                  ? {
                      privateKey:
                        this.secretForWrite(
                          input.ssh.privateKey,
                          existingSsh?.privateKey,
                        ) ?? this.inlineSecret(''),
                      ...(this.passphraseEntry(input.ssh.passphrase, existingSsh)),
                    }
                  : {
                      password:
                        this.secretForWrite(
                          input.ssh.password,
                          existingSsh?.password,
                        ) ?? this.inlineSecret(''),
                    }),
                ...(input.ssh.localBindPort
                  ? { localBindPort: input.ssh.localBindPort }
                  : {}),
              },
            }
          : { mode: ConnectionTransport.DIRECT },
    };

    return {
      id: this.buildId(input.name),
      name: input.name,
      engine: input.engine,
      host: input.host,
      port: input.port,
      database: input.database,
      username: input.username,
      transport: input.transport,
      auth,
      permissions: input.permissions,
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Deriva o segredo a persistir: se veio texto novo, cifra; se veio vazio,
   * mantem o segredo existente (usado na edicao). Undefined quando nao ha nada.
   */
  private secretForWrite(
    plaintext: string | undefined,
    existing: SecretMetadata | undefined,
  ): SecretMetadata | undefined {
    if (plaintext && plaintext.length > 0) {
      return this.inlineSecret(plaintext);
    }
    return existing;
  }

  private passphraseEntry(
    plaintext: string | undefined,
    existingSsh: { passphrase?: SecretMetadata } | undefined,
  ): { passphrase?: SecretMetadata } {
    const passphrase = this.secretForWrite(plaintext, existingSsh?.passphrase);
    return passphrase ? { passphrase } : {};
  }

  private inlineSecret(plaintext: string): InlineSecretMetadata {
    return {
      source: CredentialSource.INLINE,
      encrypted: true,
      ciphertext: this.encryption.encrypt(plaintext),
    };
  }

  private buildId(name: string): string {
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32) || 'connection';
    return `${slug}-${randomBytes(3).toString('hex')}`;
  }

  /** Zera qualquer ciphertext inline antes de sair pela API. */
  private redact(connection: DatabaseConnection): DatabaseConnection {
    const clone = JSON.parse(JSON.stringify(connection)) as DatabaseConnection;
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') {
        return;
      }
      const record = node as Record<string, unknown>;
      if (record.source === CredentialSource.INLINE && 'ciphertext' in record) {
        record.ciphertext = '';
      }
      for (const value of Object.values(record)) {
        walk(value);
      }
    };
    walk(clone);
    return clone;
  }
}
