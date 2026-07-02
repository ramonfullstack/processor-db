import { Injectable, Logger } from '@nestjs/common';
import { AddressInfo, Server, createServer } from 'node:net';
import { Client, ConnectConfig } from 'ssh2';
import {
  ConnectionTransport,
  DatabaseConnection,
  SshTunnelConfig,
} from '@dbpm/shared/domain';
import { SecretResolverService } from '../../secrets/secret-resolver.service';

export interface OpenTunnel {
  host: string;
  port: number;
  close(): Promise<void>;
}

/**
 * Abre um tunel SSH e faz port-forward local ate o host:port reais do banco,
 * atraves de um bastion. Suporta autenticacao por chave (com passphrase) ou por
 * senha. Retorna um bind local (127.0.0.1:porta) que o driver mysql2/pg usa.
 */
@Injectable()
export class SshTunnelService {
  private readonly logger = new Logger(SshTunnelService.name);

  constructor(private readonly secrets: SecretResolverService) {}

  async open(connection: DatabaseConnection): Promise<OpenTunnel> {
    const transport = connection.auth.transportConfig;
    if (transport.mode !== ConnectionTransport.SSH_TUNNEL) {
      throw new Error(
        `Conexao ${connection.id} nao esta configurada para tunel SSH.`,
      );
    }
    const ssh = transport.ssh;

    const client = new Client();
    const connectConfig = this.buildConnectConfig(connection, ssh);

    await new Promise<void>((resolve, reject) => {
      const onError = (err: Error) => {
        client.removeListener('ready', onReady);
        reject(
          new Error(
            `Falha ao conectar no bastion ${ssh.bastionHost}:${ssh.bastionPort}: ${err.message}`,
          ),
        );
      };
      const onReady = () => {
        client.removeListener('error', onError);
        resolve();
      };
      client.once('ready', onReady);
      client.once('error', onError);
      client.connect(connectConfig);
    });

    const server = await this.startForwardServer(
      client,
      connection.host,
      connection.port,
      ssh.localBindPort,
    );

    const { port } = server.address() as AddressInfo;
    this.logger.log(
      `Tunel SSH aberto para ${connection.id}: 127.0.0.1:${port} -> ${connection.host}:${connection.port} via ${ssh.bastionHost}.`,
    );

    return {
      host: '127.0.0.1',
      port,
      close: () =>
        new Promise<void>((resolve) => {
          server.close(() => {
            client.end();
            resolve();
          });
        }),
    };
  }

  private startForwardServer(
    client: Client,
    remoteHost: string,
    remotePort: number,
    localBindPort?: number,
  ): Promise<Server> {
    return new Promise<Server>((resolve, reject) => {
      const server = createServer((socket) => {
        client.forwardOut(
          socket.remoteAddress ?? '127.0.0.1',
          socket.remotePort ?? 0,
          remoteHost,
          remotePort,
          (err, stream) => {
            if (err) {
              this.logger.warn(`forwardOut falhou: ${err.message}`);
              socket.destroy();
              return;
            }
            socket.pipe(stream).pipe(socket);
          },
        );
      });
      server.once('error', reject);
      server.listen(localBindPort ?? 0, '127.0.0.1', () => resolve(server));
    });
  }

  private buildConnectConfig(
    connection: DatabaseConnection,
    ssh: SshTunnelConfig,
  ): ConnectConfig {
    const context = `SSH de ${connection.id}`;
    const base: ConnectConfig = {
      host: ssh.bastionHost,
      port: ssh.bastionPort,
      username: ssh.bastionUser,
      readyTimeout: 15_000,
    };

    if (ssh.password) {
      return {
        ...base,
        password: this.secrets.resolve(ssh.password, `senha ${context}`),
      };
    }

    if (!ssh.privateKey) {
      throw new Error(
        `Conexao ${connection.id} nao possui chave nem senha para o bastion SSH.`,
      );
    }
    return {
      ...base,
      privateKey: this.secrets.resolve(ssh.privateKey, `chave ${context}`),
      passphrase: this.secrets.resolveOptional(
        ssh.passphrase,
        `passphrase ${context}`,
      ),
    };
  }
}
