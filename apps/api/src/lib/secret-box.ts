import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

import type { Env } from '../config/env.ts';

/**
 * Small secrets an admin saves in `app_settings` (the SMS API key): AES-256-GCM. The key is
 * derived from NID_ENCRYPTION_KEY with HKDF, so production needs no new variable, and a leaked
 * settings row reveals nothing without it.
 */
export interface SecretBox {
  encrypt(plain: string): string;
  /** Throws when the value was tampered with or sealed with another key. */
  decrypt(sealed: string): string;
}

const VERSION = 's1';
const IV_BYTES = 12;
const INFO = 'mistri:app-settings-secret:v1';

export function secretKeyFromEnv(env: Pick<Env, 'NID_ENCRYPTION_KEY'>): Buffer | null {
  if (!env.NID_ENCRYPTION_KEY) return null;
  const master = Buffer.from(env.NID_ENCRYPTION_KEY, 'base64url');
  return Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), INFO, 32));
}

/** Null without a key: secrets cannot be saved or read. */
export function createSecretBox(key: Buffer | null): SecretBox | null {
  if (!key) return null;
  return {
    encrypt(plain) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return [VERSION, iv, cipher.getAuthTag(), ciphertext]
        .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
        .join('.');
    },
    decrypt(sealed) {
      const [version, iv, tag, ciphertext] = sealed.split('.');
      if (version !== VERSION || !iv || !tag || !ciphertext) {
        throw new Error('Unknown secret format');
      }
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([
        decipher.update(Buffer.from(ciphertext, 'base64url')),
        decipher.final(),
      ]).toString('utf8');
    },
  };
}
