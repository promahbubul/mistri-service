import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

import type { Env } from '../config/env.ts';
import { AppError } from '../shared/app-error.ts';

/**
 * NID numbers at rest (packages/shared workers.ts): AES-256-GCM ciphertext so the admin can read
 * it back, plus a keyed HMAC-SHA256 so a duplicate NID is found without decrypting every row.
 * Two separate keys: leaking the hash key does not reveal any number.
 */
export interface NidKeys {
  encryptionKey: Buffer;
  hashKey: Buffer;
}

const VERSION = 'v1';
const IV_BYTES = 12;

const notConfigured = () =>
  new AppError(503, 'INTERNAL_ERROR', 'মিস্ত্রী নিবন্ধন এখন চালু নেই, একটু পরে আবার চেষ্টা করুন');

export function nidKeysFromEnv(
  env: Pick<Env, 'NID_ENCRYPTION_KEY' | 'NID_HASH_KEY'>,
): NidKeys | null {
  if (!env.NID_ENCRYPTION_KEY || !env.NID_HASH_KEY) return null;
  return {
    encryptionKey: Buffer.from(env.NID_ENCRYPTION_KEY, 'base64url'),
    hashKey: Buffer.from(env.NID_HASH_KEY, 'base64url'),
  };
}

export function createNidCrypto(keys: NidKeys | null) {
  function requireKeys(): NidKeys {
    if (!keys) throw notConfigured();
    return keys;
  }

  return {
    /** `v1.<iv>.<tag>.<ciphertext>`, base64url parts (fits nid_number_enc VARCHAR(255)). */
    encrypt(nidNumber: string): string {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', requireKeys().encryptionKey, iv);
      const ciphertext = Buffer.concat([cipher.update(nidNumber, 'utf8'), cipher.final()]);
      return [VERSION, iv, cipher.getAuthTag(), ciphertext]
        .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
        .join('.');
    },

    /** Throws when the value was tampered with or encrypted with another key. */
    decrypt(stored: string): string {
      const [version, iv, tag, ciphertext] = stored.split('.');
      if (version !== VERSION || !iv || !tag || !ciphertext) {
        throw new Error('Unknown NID ciphertext format');
      }
      const decipher = createDecipheriv(
        'aes-256-gcm',
        requireKeys().encryptionKey,
        Buffer.from(iv, 'base64url'),
      );
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([
        decipher.update(Buffer.from(ciphertext, 'base64url')),
        decipher.final(),
      ]).toString('utf8');
    },

    /** 64 hex characters (nid_number_hash, unique). Same number, same hash. */
    hash(nidNumber: string): string {
      return createHmac('sha256', requireKeys().hashKey).update(nidNumber).digest('hex');
    },
  };
}

export type NidCrypto = ReturnType<typeof createNidCrypto>;
