import { Injectable } from '@nestjs/common';
import {
  ConnectionPermission,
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
      database: 'erp',
      permissions: [ConnectionPermission.READ_ONLY, ConnectionPermission.KILL_QUERY],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'pg-staging',
      name: 'PostgreSQL Staging',
      engine: DatabaseEngine.POSTGRES,
      host: 'pg-staging.internal',
      database: 'app',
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
