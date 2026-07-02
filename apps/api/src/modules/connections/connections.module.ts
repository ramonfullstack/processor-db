import { Module } from '@nestjs/common';
import { SecretsModule } from '../secrets/secrets.module';
import { AdaptersModule } from '../processes/adapters.module';
import { ConnectionsController } from './connections.controller';
import { ConnectionsRepository } from './connections.repository';
import { ConnectionsService } from './connections.service';

@Module({
  imports: [SecretsModule, AdaptersModule],
  controllers: [ConnectionsController],
  providers: [ConnectionsRepository, ConnectionsService],
  exports: [ConnectionsService],
})
export class ConnectionsModule {}
