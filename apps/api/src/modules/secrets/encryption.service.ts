import { Injectable, Logger } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Cifra/decifra segredos inline com AES-256-GCM. A chave de 32 bytes vem de
 * `DBPM_ENCRYPTION_KEY` (hex ou base64). Se ausente, uma chave e gerada e
 * persistida em `apps/api/data/.enc-key` no primeiro boot (arquivo gitignored).
 */
@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly key: Buffer;

  constructor() {
    this.key = this.loadOrCreateKey();
  }

  /** Retorna "ivB64:tagB64:dataB64". */
  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return [
      iv.toString('base64'),
      tag.toString('base64'),
      data.toString('base64'),
    ].join(':');
  }

  decrypt(payload: string): string {
    const parts = payload.split(':');
    if (parts.length !== 3) {
      throw new Error('Payload cifrado invalido (esperado iv:tag:data).');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(ivB64, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  private loadOrCreateKey(): Buffer {
    const envKey = process.env.DBPM_ENCRYPTION_KEY;
    if (envKey && envKey.trim() !== '') {
      const buf = this.parseKey(envKey.trim());
      if (buf.length !== 32) {
        throw new Error(
          'DBPM_ENCRYPTION_KEY deve ter 32 bytes (hex de 64 chars ou base64).',
        );
      }
      return buf;
    }

    const keyPath = join(process.cwd(), 'data', '.enc-key');
    if (existsSync(keyPath)) {
      return this.parseKey(readFileSync(keyPath, 'utf8').trim());
    }

    const key = randomBytes(32);
    mkdirSync(dirname(keyPath), { recursive: true });
    writeFileSync(keyPath, key.toString('base64'), { mode: 0o600 });
    this.logger.warn(
      `Chave de criptografia gerada em ${keyPath}. Faca backup: perde-la torna as senhas cadastradas irrecuperaveis.`,
    );
    return key;
  }

  private parseKey(value: string): Buffer {
    if (/^[0-9a-fA-F]{64}$/.test(value)) {
      return Buffer.from(value, 'hex');
    }
    return Buffer.from(value, 'base64');
  }
}
