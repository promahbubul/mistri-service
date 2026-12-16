import { describe, expect, it } from 'vitest';

import {
  CLOUDINARY_IMAGE_TRANSFORMATION,
  UPLOAD_PURPOSES,
  UPLOAD_RULES,
  buildUploadKey,
  cloudinaryDeliveryType,
  isUploadKeyOwnedBy,
  maxUploadBytes,
  parseUploadKey,
  signUploadBodySchema,
  signUploadResponseSchema,
  updateMeBodySchema,
  uploadKeySchema,
  uploadResourceType,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const USER = '0193b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b';
const OTHER = '0193b3c4-5d6e-7f80-9a1b-000000000000';
const FILE = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const MB = 1024 * 1024;

describe('UPLOAD_RULES', () => {
  it('keeps NID, booking photos and payment proof private; avatars, portfolio and products public', () => {
    const publicPurposes = UPLOAD_PURPOSES.filter((p) => UPLOAD_RULES[p].access === 'public');
    expect(publicPurposes).toEqual(['AVATAR', 'PORTFOLIO', 'PRODUCT', 'SKILL']);
  });

  it('maps access to the Cloudinary delivery type', () => {
    expect(cloudinaryDeliveryType('AVATAR')).toBe('upload');
    expect(cloudinaryDeliveryType('NID')).toBe('authenticated');
    expect(cloudinaryDeliveryType('PAYMENT_PROOF')).toBe('authenticated');
  });

  it('gives every private purpose a download-URL lifetime (NID 5 min, others 15)', () => {
    for (const purpose of UPLOAD_PURPOSES) {
      const rule = UPLOAD_RULES[purpose];
      expect(rule.readUrlTtlSeconds === null).toBe(rule.access === 'public');
    }
    expect(UPLOAD_RULES.NID.readUrlTtlSeconds).toBe(300);
    expect(UPLOAD_RULES.PAYMENT_PROOF.readUrlTtlSeconds).toBe(900);
  });

  it('allows video only in the portfolio', () => {
    const withVideo = UPLOAD_PURPOSES.filter((p) => maxUploadBytes(p, 'video/mp4') !== null);
    expect(withVideo).toEqual(['PORTFOLIO']);
  });

  it('uses a unique key prefix per purpose', () => {
    const prefixes = UPLOAD_PURPOSES.map((p) => UPLOAD_RULES[p].prefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });

  it('signs a resize + metadata strip into image uploads', () => {
    expect(CLOUDINARY_IMAGE_TRANSFORMATION).toBe('c_limit,w_1600,h_1600/fl_force_strip');
    expect(uploadResourceType('image/webp')).toBe('image');
    expect(uploadResourceType('video/mp4')).toBe('video');
  });
});

describe('signUploadBodySchema', () => {
  it('accepts an avatar image within the limit', () => {
    expect(
      signUploadBodySchema.parse({
        purpose: 'AVATAR',
        contentType: 'image/webp',
        sizeBytes: 300_000,
      }),
    ).toBeTruthy();
  });

  it('accepts a payment proof screenshot', () => {
    expect(
      signUploadBodySchema.safeParse({
        purpose: 'PAYMENT_PROOF',
        contentType: 'image/png',
        sizeBytes: 200_000,
      }).success,
    ).toBe(true);
  });

  it('accepts a 50 MB portfolio video but not 51 MB', () => {
    const base = { purpose: 'PORTFOLIO', contentType: 'video/mp4' };
    expect(signUploadBodySchema.safeParse({ ...base, sizeBytes: 50 * MB }).success).toBe(true);
    expect(signUploadBodySchema.safeParse({ ...base, sizeBytes: 51 * MB }).success).toBe(false);
  });

  it('rejects a video for booking photos with a Bangla message on contentType', () => {
    const result = signUploadBodySchema.safeParse({
      purpose: 'BOOKING_BEFORE',
      contentType: 'video/mp4',
      sizeBytes: 1000,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['contentType']);
    expect(result.error?.issues[0]?.message).toBe('এই ধরনের ফাইল এখানে দেওয়া যাবে না');
  });

  it('rejects an image over 5 MB with the limit in the message', () => {
    const result = signUploadBodySchema.safeParse({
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
    expect(signUploadBodySchema.safeParse(body).success).toBe(false);
  });
});

describe('signUploadResponseSchema', () => {
  const response = {
    key: `nid/${USER}/${FILE}`,
    uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
    method: 'POST',
    fields: {
      api_key: '123456789012345',
      timestamp: '1796889600',
      public_id: `mistri-dev/nid/${USER}/${FILE}`,
      type: 'authenticated',
      allowed_formats: 'jpg,png,webp',
      overwrite: 'false',
      transformation: CLOUDINARY_IMAGE_TRANSFORMATION,
      signature: 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3',
    },
    expiresAt: '2026-12-10T08:05:00.000Z',
  };

  it('accepts a signed POST with the Cloudinary fields', () => {
    expect(signUploadResponseSchema.parse(response)).toEqual(response);
  });

  it('allows video uploads without a transformation', () => {
    const { transformation: _transformation, ...fields } = response.fields;
    expect(signUploadResponseSchema.safeParse({ ...response, fields }).success).toBe(true);
  });

  it.each([
    { method: 'PUT' },
    { fields: { ...response.fields, overwrite: 'true' } },
    { fields: { ...response.fields, type: 'private' } },
    { fields: { ...response.fields, signature: undefined } },
  ])('rejects %j', (change) => {
    expect(signUploadResponseSchema.safeParse({ ...response, ...change }).success).toBe(false);
  });
});

describe('storage keys', () => {
  it('builds <prefix>/<userId>/<fileId> without an extension', () => {
    expect(buildUploadKey('BOOKING_AFTER', USER, FILE)).toBe(`booking-after/${USER}/${FILE}`);
    expect(buildUploadKey('PAYMENT_PROOF', USER, FILE)).toBe(`payment-proof/${USER}/${FILE}`);
  });

  it('round-trips through parseUploadKey and uploadKeySchema', () => {
    const key = buildUploadKey('PORTFOLIO', USER, FILE);
    expect(parseUploadKey(key)).toEqual({ purpose: 'PORTFOLIO', userId: USER, fileId: FILE });
    expect(uploadKeySchema.safeParse(key).success).toBe(true);
  });

  it.each([
    `avatars/${USER}/${FILE}.jpg`,
    `covers/${USER}/${FILE}`,
    `avatars/${USER}/../${FILE}`,
    `avatars/rahima/${FILE}`,
    `/avatars/${USER}/${FILE}`,
    `mistri-prod/avatars/${USER}/${FILE}`,
    '',
  ])('rejects %s', (key) => {
    expect(parseUploadKey(key)).toBeNull();
    expect(uploadKeySchema.safeParse(key).success).toBe(false);
  });

  it('checks ownership and purpose', () => {
    const key = buildUploadKey('AVATAR', USER, FILE);
    expect(isUploadKeyOwnedBy(key, 'AVATAR', USER)).toBe(true);
    expect(isUploadKeyOwnedBy(key, 'AVATAR', OTHER)).toBe(false);
    expect(isUploadKeyOwnedBy(key, 'NID', USER)).toBe(false);
  });

  it('PATCH /me only accepts a valid upload key as avatarKey', () => {
    expect(updateMeBodySchema.safeParse({ avatarKey: `avatars/${USER}/${FILE}` }).success).toBe(
      true,
    );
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
      path: '/uploads/sign',
      request: {
        body: { content: { 'application/json': { schema: signUploadBodySchema } } },
      },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: signUploadResponseSchema } },
        },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'SignUploadBody',
        'SignUploadResponse',
        'CloudinaryUploadFields',
        'UploadPurpose',
      ]),
    );
  });
});
