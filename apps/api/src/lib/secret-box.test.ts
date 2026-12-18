import { randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { createSecretBox, secretKeyFromEnv } from './secret-box.ts';

const NID_ENCRYPTION_KEY = randomBytes(32).toString('base64url');

describe('secret box', () => {
  it('seals and opens a secret, with a new IV each time', () => {
    const box = createSecretBox(secretKeyFromEnv({ NID_ENCRYPTION_KEY }))!;
    const first = box.encrypt('abc123');
    expect(first).not.toContain('abc123');
    expect(box.encrypt('abc123')).not.toBe(first);
    expect(box.decrypt(first)).toBe('abc123');
  });

  it('uses a key other than the NID key itself', () => {
    expect(
      secretKeyFromEnv({ NID_ENCRYPTION_KEY })!.equals(
        Buffer.from(NID_ENCRYPTION_KEY, 'base64url'),
      ),
    ).toBe(false);
  });

  it('refuses a value sealed with another key or changed', () => {
    const box = createSecretBox(secretKeyFromEnv({ NID_ENCRYPTION_KEY }))!;
    const other = createSecretBox(randomBytes(32))!;
    const sealed = box.encrypt('abc123');
    expect(() => other.decrypt(sealed)).toThrow();
    const [version, iv, tag] = sealed.split('.');
    const changed = Buffer.from('abc124').toString('base64url');
    expect(() => box.decrypt([version, iv, tag, changed].join('.'))).toThrow();
  });

  it('is null without a key', () => {
    expect(secretKeyFromEnv({ NID_ENCRYPTION_KEY: undefined })).toBeNull();
    expect(createSecretBox(null)).toBeNull();
  });
});
