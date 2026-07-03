import { CredentialSource, SecretMetadata } from '@dbpm/shared/domain';
import { EncryptionService } from './encryption.service';
import { SecretResolverService } from './secret-resolver.service';

describe('SecretResolverService', () => {
  let encryption: EncryptionService;
  let resolver: SecretResolverService;

  beforeAll(() => {
    process.env.DBPM_ENCRYPTION_KEY = 'b'.repeat(64);
    encryption = new EncryptionService();
    resolver = new SecretResolverService(encryption);
  });

  it('decifra segredo INLINE', () => {
    const metadata: SecretMetadata = {
      source: CredentialSource.INLINE,
      encrypted: true,
      ciphertext: encryption.encrypt('minha-senha'),
    };
    expect(resolver.resolve(metadata, 'teste')).toBe('minha-senha');
  });

  it('lanca com contexto quando o ciphertext INLINE esta corrompido', () => {
    const metadata: SecretMetadata = {
      source: CredentialSource.INLINE,
      encrypted: true,
      ciphertext: 'lixo',
    };
    expect(() => resolver.resolve(metadata, 'senha X')).toThrow(/senha X/);
  });

  it('resolve segredo via env', () => {
    process.env.DBPM_TEST_SECRET = 'valor-env';
    const metadata: SecretMetadata = {
      source: CredentialSource.SECRET_REF,
      secretRef: { provider: 'env', key: 'DBPM_TEST_SECRET' },
    };
    expect(resolver.resolve(metadata, 'ctx')).toBe('valor-env');
    delete process.env.DBPM_TEST_SECRET;
  });

  it('lanca quando a env var nao esta definida', () => {
    const metadata: SecretMetadata = {
      source: CredentialSource.SECRET_REF,
      secretRef: { provider: 'env', key: 'DBPM_NAO_EXISTE' },
    };
    expect(() => resolver.resolve(metadata, 'ctx')).toThrow(/DBPM_NAO_EXISTE/);
  });

  it('lanca para providers ainda nao integrados', () => {
    const metadata: SecretMetadata = {
      source: CredentialSource.SECRET_REF,
      secretRef: { provider: 'vault', key: 'k' },
    };
    expect(() => resolver.resolve(metadata, 'ctx')).toThrow(/nao integrado/);
  });

  it('resolveOptional retorna undefined sem metadata', () => {
    expect(resolver.resolveOptional(undefined, 'ctx')).toBeUndefined();
  });
});
