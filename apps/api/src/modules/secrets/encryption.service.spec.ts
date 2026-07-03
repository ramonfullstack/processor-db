import { EncryptionService } from './encryption.service';

describe('EncryptionService', () => {
  const originalKey = process.env.DBPM_ENCRYPTION_KEY;
  let service: EncryptionService;

  beforeAll(() => {
    // Chave fixa (32 bytes hex) para evitar escrita de arquivo em disco.
    process.env.DBPM_ENCRYPTION_KEY = 'a'.repeat(64);
    service = new EncryptionService();
  });

  afterAll(() => {
    if (originalKey === undefined) {
      delete process.env.DBPM_ENCRYPTION_KEY;
    } else {
      process.env.DBPM_ENCRYPTION_KEY = originalKey;
    }
  });

  it('faz round-trip de encrypt/decrypt', () => {
    const secret = 'senha-super-secreta-123';
    const payload = service.encrypt(secret);
    expect(payload).not.toContain(secret);
    expect(payload.split(':')).toHaveLength(3);
    expect(service.decrypt(payload)).toBe(secret);
  });

  it('gera IV aleatorio: mesma entrada produz ciphertexts diferentes', () => {
    const a = service.encrypt('x');
    const b = service.encrypt('x');
    expect(a).not.toBe(b);
    expect(service.decrypt(a)).toBe('x');
    expect(service.decrypt(b)).toBe('x');
  });

  it('lanca quando o payload esta corrompido (auth tag invalida)', () => {
    const payload = service.encrypt('valor');
    const [iv, , data] = payload.split(':');
    const tampered = [iv, Buffer.from('0'.repeat(16)).toString('base64'), data].join(':');
    expect(() => service.decrypt(tampered)).toThrow();
  });

  it('lanca quando o formato do payload e invalido', () => {
    expect(() => service.decrypt('nao-tem-tres-partes')).toThrow(/invalido/i);
  });

  it('aceita string vazia e devolve string vazia', () => {
    const payload = service.encrypt('');
    expect(service.decrypt(payload)).toBe('');
  });

  it('rejeita chave de tamanho invalido no boot', () => {
    process.env.DBPM_ENCRYPTION_KEY = 'curta';
    expect(() => new EncryptionService()).toThrow(/32 bytes/);
    process.env.DBPM_ENCRYPTION_KEY = 'a'.repeat(64);
  });
});
