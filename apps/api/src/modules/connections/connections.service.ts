import { Injectable } from '@nestjs/common';
import {
  ConnectionPermission,
  ConnectionTransport,
  CredentialSource,
  DatabaseConnection,
  DatabaseEngine,
} from '@dbpm/shared/domain';

@Injectable()
export class ConnectionsService {
  private readonly connections: DatabaseConnection[] = [
    {
      id: 'mysql-prod',
      name: 'MySQL Production',
      engine: DatabaseEngine.MYSQL,
      host: 'mysql-prod.internal',
      port: 3306,
      database: 'erp',
      username: 'process_manager',
      transport: ConnectionTransport.DIRECT,
      auth: {
        method: 'username-password',
        credentials: {
          type: 'password',
          password: {
            source: CredentialSource.SECRET_REF,
            secretRef: {
              provider: 'env',
              key: 'DBPM_MYSQL_PROD_PASSWORD',
            },
          },
        },
        ssl: {
          enabled: true,
          rejectUnauthorized: true,
        },
        transportConfig: {
          mode: ConnectionTransport.DIRECT,
        },
      },
      permissions: [ConnectionPermission.READ_ONLY, ConnectionPermission.KILL_QUERY],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'pg-staging',
      name: 'PostgreSQL Staging',
      engine: DatabaseEngine.POSTGRES,
      host: 'pg-staging.internal',
      port: 5432,
      database: 'app',
      username: 'process_manager',
      transport: ConnectionTransport.SSH_TUNNEL,
      auth: {
        method: 'username-password',
        credentials: {
          type: 'password',
          password: {
            source: CredentialSource.SECRET_REF,
            secretRef: {
              provider: 'env',
              key: 'DBPM_PG_STAGING_PASSWORD',
            },
          },
        },
        ssl: {
          enabled: true,
          rejectUnauthorized: true,
          caCert: {
            source: CredentialSource.SECRET_REF,
            secretRef: {
              provider: 'env',
              key: 'DBPM_PG_STAGING_CA_CERT',
            },
          },
        },
        transportConfig: {
          mode: ConnectionTransport.SSH_TUNNEL,
          ssh: {
            enabled: true,
            bastionHost: 'bastion.internal',
            bastionPort: 22,
            bastionUser: 'db-observer',
            privateKey: {
              source: CredentialSource.SECRET_REF,
              secretRef: {
                provider: 'env',
                key: 'DBPM_PG_STAGING_SSH_KEY',
              },
            },
            passphrase: {
              source: CredentialSource.SECRET_REF,
              secretRef: {
                provider: 'env',
                key: 'DBPM_PG_STAGING_SSH_PASSPHRASE',
              },
            },
          },
        },
      },
      permissions: [
        ConnectionPermission.READ_ONLY,
        ConnectionPermission.KILL_QUERY,
        ConnectionPermission.KILL_SESSION,
      ],
      createdAt: new Date().toISOString(),
    },
  ];

  listConnections() {
    return this.connections;
  }
}
