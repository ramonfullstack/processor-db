import { Module } from '@nestjs/common';
import { EncryptionService } from './encryption.service';
import { SecretResolverService } from './secret-resolver.service';

@Module({
  providers: [EncryptionService, SecretResolverService],
  exports: [EncryptionService, SecretResolverService],
})
export class SecretsModule {}
