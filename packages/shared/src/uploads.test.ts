import { describe, expect, it } from 'vitest';

import {
  UPLOAD_PURPOSES,
  UPLOAD_RULES,
  buildUploadKey,
  isUploadKeyOwnedBy,
  maxUploadBytes,
  parseUploadKey,
  presignUploadBodySchema,
  presignUploadResponseSchema,
  updateMeBodySchema,
  uploadKeySchema,
} from './index.js';
import { createApiRegistry, generateOpenApiDocument } from './openapi.js';

const USER = '0193b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b';
const OTHER = '0193b3c4-5d6e-7f80-9a1b-000000000000';
const FILE = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const MB = 1024 * 1024;

describe('UPLOAD_RULES', () => {
  it('keeps NID and booking photos private, avatars and portfolio public', () => {
    expect(UPLOAD_RULES.NID.bucket).toBe('private');
    expect(UPLOAD_RULES.BOOKING_REQUEST.bucket).toBe('private');
    expect(UPLOAD_RULES.BOOKING_BEFORE.bucket).toBe('private');
    expect(UPLOAD_RULES.BOOKING_AFTER.bucket).toBe('private');
    expect(UPLOAD_RULES.AVATAR.bucket).toBe('public');
    expect(UPLOAD_RULES.PORTFOLIO.bucket).toBe('public');
  });

  it('gives every private purpose a signed-URL lifetime (NID 5 min)', () => {
    for (const purpose of UPLOAD_PURPOSES) {
      const rule = UPLOAD_RULES[purpose];
      expect(rule.readUrlTtlSeconds === null).toBe(rule.bucket === 'public');
    }
    expect(UPLOAD_RULES.NID.readUrlTtlSeconds).toBe(300);
  });

  it('allows video only in the portfolio', () => {
    const withVideo = UPLOAD_PURPOSES.filter((p) => maxUploadBytes(p, 'video/mp4') !== null);
    expect(withVideo).toEqual(['PORTFOLIO']);
  });

  it('uses a unique key prefix per purpose', () => {
    const prefixes = UPLOAD_PURPOSES.map((p) => UPLOAD_RULES[p].prefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });
});

describe('presignUploadBodySchema', () => {
  it('accepts an avatar image within the limit', () => {
    expect(
      presignUploadBodySchema.parse({
        purpose: 'AVATAR',
        contentType: 'image/webp',
        sizeBytes: 300_000,
      }),
    ).toBeTruthy();
  });

  it('accepts a 50 MB portfolio video but not 51 MB', () => {
    const base = { purpose: 'PORTFOLIO', contentType: 'video/mp4' };
    expect(presignUploadBodySchema.safeParse({ ...base, sizeBytes: 50 * MB }).success).toBe(true);
    expect(presignUploadBodySchema.safeParse({ ...base, sizeBytes: 51 * MB }).success).toBe(false);
  });

  it('rejects a video for booking photos with a Bangla message on contentType', () => {
    const result = presignUploadBodySchema.safeParse({
      purpose: 'BOOKING_BEFORE',
      contentType: 'video/mp4',
      sizeBytes: 1000,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['contentType']);
    expect(result.error?.issues[0]?.message).toBe('এই ধরনের ফাইল এখানে দেওয়া যাবে না');
  });

  it('rejects an image over 5 MB with the limit in the message', () => {
    const result = presignUploadBodySchema.safeParse({
      purpose: 'NID',
      contentType: 'image/jpeg',
      sizeBytes: 5 * MB + 1,
    });
    expect(result.error?.issues[0]?.path).toEqual(['sizeBytes']);
    expect(result.error?.issues[0]?.message).toBe('ফাইল অনেক বড় (সর্বোচ্চ 5 MB)');
  });

  it.each([
    { purpose: 'AVATAR', contentType: 'image/gif', sizeBytes: 10 },
    { purpose: 'AVATAR', contentType: 'image/svg+xml', sizeBytes: 10 },
    { purpose: 'AVATAR', contentType: 'image/png', sizeBytes: 0 },
    { purpose: 'AVATAR', contentType: 'image/png', sizeBytes: 1.5 },
    { purpose: 'COVER', contentType: 'image/png', sizeBytes: 10 },
  ])('rejects %j', (body) => {
    expect(presignUploadBodySchema.safeParse(body).success).toBe(false);
  });

  it('presign response requires PUT and an expiry', () => {
    expect(
      presignUploadResponseSchema.parse({
        key: `avatars/${USER}/${FILE}.webp`,
        uploadUrl: 'https://example.r2.cloudflarestorage.com/x?sig=1',
        method: 'PUT',
        headers: { 'Content-Type': 'image/webp', 'Content-Length': '300000' },
        expiresAt: '2026-12-10T08:05:00.000Z',
      }),
    ).toBeTruthy();
  });
});

describe('storage keys', () => {
  it('builds <prefix>/<userId>/<fileId>.<ext>', () => {
    expect(buildUploadKey('BOOKING_AFTER', USER, FILE, 'image/jpeg')).toBe(
      `booking-after/${USER}/${FILE}.jpg`,
    );
  });

  it('round-trips through parseUploadKey and uploadKeySchema', () => {
    const key = buildUploadKey('PORTFOLIO', USER, FILE, 'video/mp4');
    expect(parseUploadKey(key)).toEqual({
      purpose: 'PORTFOLIO',
      userId: USER,
      fileId: FILE,
      extension: 'mp4',
    });
    expect(uploadKeySchema.safeParse(key).success).toBe(true);
  });

  it.each([
    `avatars/${USER}/${FILE}.gif`,
    `covers/${USER}/${FILE}.jpg`,
    `avatars/${USER}/../${FILE}.jpg`,
    `avatars/rahima/${FILE}.jpg`,
    `/avatars/${USER}/${FILE}.jpg`,
    '',
  ])('rejects %s', (key) => {
    expect(parseUploadKey(key)).toBeNull();
    expect(uploadKeySchema.safeParse(key).success).toBe(false);
  });

  it('checks ownership and purpose', () => {
    const key = buildUploadKey('AVATAR', USER, FILE, 'image/png');
    expect(isUploadKeyOwnedBy(key, 'AVATAR', USER)).toBe(true);
    expect(isUploadKeyOwnedBy(key, 'AVATAR', OTHER)).toBe(false);
    expect(isUploadKeyOwnedBy(key, 'NID', USER)).toBe(false);
  });

  it('PATCH /me only accepts a valid upload key as avatarKey', () => {
    expect(
      updateMeBodySchema.safeParse({ avatarKey: `avatars/${USER}/${FILE}.webp` }).success,
    ).toBe(true);
    expect(updateMeBodySchema.safeParse({ avatarKey: 'https://evil.example/x.png' }).success).toBe(
      false,
    );
  });
});

describe('OpenAPI', () => {
  it('exposes the upload schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'post',
      path: '/uploads/presign',
      request: {
        body: { content: { 'application/json': { schema: presignUploadBodySchema } } },
      },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: presignUploadResponseSchema } },
        },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining(['PresignUploadBody', 'PresignUploadResponse', 'UploadPurpose']),
    );
  });
});
