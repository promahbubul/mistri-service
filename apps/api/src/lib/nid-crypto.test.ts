import { randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { loadEnv } from '../config/env.ts';
import { AppError } from '../shared/app-error.ts';

import { createNidCrypto } from './nid-crypto.ts';

const keys = { encryptionKey: randomBytes(32), hashKey: randomBytes(32) };
// A made-up 10-digit number, not a real NID.
const NID = '1234567890';

describe('nid crypto', () => {
  it('encrypts with a fresh IV each time and decrypts back', () => {
    const nid = createNidCrypto(keys);
    const a = nid.encrypt(NID);
    const b = nid.encrypt(NID);
    expect(a).not.toBe(b);
    expect(a).not.toContain(NID);
    expect(a.length).toBeLessThanOrEqual(255);
    expect(nid.decrypt(a)).toBe(NID);
    expect(nid.decrypt(b)).toBe(NID);
  });

  it('refuses a tampered ciphertext and another key', () => {
    const nid = createNidCrypto(keys);
    const stored = nid.encrypt(NID);
    const parts = stored.split('.');
    const tampered = [...parts.slice(0, 3), Buffer.from('0000000000').toString('base64url')];
    expect(() => nid.decrypt(tampered.join('.'))).toThrow();
    const other = createNidCrypto({ ...keys, encryptionKey: randomBytes(32) });
    expect(() => other.decrypt(stored)).toThrow();
  });

  it('hashes the same number the same way, and differently with another key', () => {
    const nid = createNidCrypto(keys);
    expect(nid.hash(NID)).toMatch(/^[0-9a-f]{64}$/);
    expect(nid.hash(NID)).toBe(nid.hash(NID));
    expect(nid.hash(NID)).not.toBe(nid.hash('1234567891'));
    expect(createNidCrypto({ ...keys, hashKey: randomBytes(32) }).hash(NID)).not.toBe(
      nid.hash(NID),
    );
  });

  it('answers 503 without keys', () => {
    expect(() => createNidCrypto(null).hash(NID)).toThrow(AppError);
  });
});

describe('loadEnv: NID keys', () => {
  const base = { DATABASE_URL: 'mysql://u:p@localhost:3306/db', JWT_ACCESS_SECRET: 'x'.repeat(32) };
  const key = randomBytes(32).toString('base64url');

  it('needs both or none outside production, a 32-byte encryption key', () => {
    expect(() => loadEnv(base)).not.toThrow();
    expect(() => loadEnv({ ...base, NID_ENCRYPTION_KEY: key, NID_HASH_KEY: key })).not.toThrow();
    expect(() => loadEnv({ ...base, NID_HASH_KEY: key })).toThrow(/NID_ENCRYPTION_KEY/);
    expect(() => loadEnv({ ...base, NID_ENCRYPTION_KEY: 'too-short', NID_HASH_KEY: key })).toThrow(
      /32 bytes/,
    );
  });
});
