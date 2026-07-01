import { Injectable } from '@nestjs/common';
import {
  DatabaseEngine,
  DatabaseProcessAdapter,
} from '@dbpm/shared/domain';
import { MySqlAdapter } from './mysql.adapter';
import { PostgresAdapter } from './postgres.adapter';

@Injectable()
export class AdapterRegistry {
  constructor(
    private readonly mySqlAdapter: MySqlAdapter,
    private readonly postgresAdapter: PostgresAdapter,
  ) {}

  get(engine: DatabaseEngine): DatabaseProcessAdapter {
    switch (engine) {
      case DatabaseEngine.MYSQL:
        return this.mySqlAdapter;
      case DatabaseEngine.POSTGRES:
        return this.postgresAdapter;
      default:
        throw new Error(`Unsupported engine: ${engine}`);
    }
  }
}
