import { Injectable, Logger } from '@nestjs/common';
import { CredentialSource, SecretMetadata } from '@dbpm/shared/domain';
import { EncryptionService } from './encryption.service';

/**
 * Resolve os segredos modelados nos contratos (SecretMetadata) para o valor
 * bruto em runtime, sem que o valor precise trafegar no contrato principal.
 *
 * Hoje suporta o provider `env`. Vault / AWS Secrets Manager / Azure Key Vault
 * e segredos inline criptografados ficam com stub explicito para evitar que a
 * conexao caia silenciosamente em um caminho inseguro.
 */
@Injectable()
export class SecretResolverService {
  private readonly logger = new Logger(SecretResolverService.name);

  constructor(private readonly encryption: EncryptionService) {}

  /**
   * Resolve um segredo opcional. Retorna undefined quando nao houver metadata.
   */
  resolveOptional(
    metadata: SecretMetadata | undefined,
    context: string,
  ): string | undefined {
    if (!metadata) {
      return undefined;
    }
    return this.resolve(metadata, context);
  }

  resolve(metadata: SecretMetadata, context: string): string {
    if (metadata.source === CredentialSource.INLINE) {
      try {
        return this.encryption.decrypt(metadata.ciphertext);
      } catch (error) {
        throw new Error(
          `Falha ao decifrar segredo inline (${context}): ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    const { secretRef } = metadata;

    switch (secretRef.provider) {
      case 'env': {
        const value = process.env[secretRef.key];
        if (value === undefined || value === '') {
          throw new Error(
            `Variavel de ambiente ${secretRef.key} nao definida para ${context}.`,
          );
        }
        return value;
      }
      case 'vault':
      case 'aws-secrets-manager':
      case 'azure-key-vault':
        throw new Error(
          `Provider de segredo "${secretRef.provider}" (${context}) ainda nao integrado.`,
        );
      default: {
        const exhaustiveCheck: never = secretRef.provider;
        throw new Error(`Provider de segredo desconhecido: ${String(exhaustiveCheck)}`);
      }
    }
  }
}
