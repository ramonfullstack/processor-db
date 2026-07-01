import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ConnectionsModule } from '../connections/connections.module';
import { AdapterRegistry } from './services/adapter.registry';
import { MySqlAdapter } from './services/mysql.adapter';
import { PostgresAdapter } from './services/postgres.adapter';
import { ProcessesController } from './processes.controller';
import { ProcessesService } from './processes.service';

@Module({
  imports: [ConnectionsModule, AuditModule],
  controllers: [ProcessesController],
  providers: [
    ProcessesService,
    AdapterRegistry,
    MySqlAdapter,
    PostgresAdapter,
  ],
})
export class ProcessesModule {}
