import { Module } from '@nestjs/common';
import { SecretsModule } from '../secrets/secrets.module';
import { AdapterRegistry } from './services/adapter.registry';
import { MySqlAdapter } from './services/mysql.adapter';
import { PostgresAdapter } from './services/postgres.adapter';
import { SshTunnelService } from './services/ssh-tunnel.service';

/**
 * Reune os adapters de banco (e o tunel SSH) num modulo compartilhado para que
 * tanto ProcessesModule quanto ConnectionsModule (test de conexao) possam usar
 * o AdapterRegistry sem dependencia circular.
 */
@Module({
  imports: [SecretsModule],
  providers: [SshTunnelService, MySqlAdapter, PostgresAdapter, AdapterRegistry],
  exports: [AdapterRegistry],
})
export class AdaptersModule {}
