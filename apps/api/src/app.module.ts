import { Module } from '@nestjs/common';
import { AuditModule } from './modules/audit/audit.module';
import { ConnectionsModule } from './modules/connections/connections.module';
import { ProcessesModule } from './modules/processes/processes.module';

@Module({
  imports: [AuditModule, ConnectionsModule, ProcessesModule],
})
export class AppModule {}
