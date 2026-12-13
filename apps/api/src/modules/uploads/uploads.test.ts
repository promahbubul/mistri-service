import type { PrismaClient } from '../../db/index.ts';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import { loadEnv } from '../../config/env.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import { createStorage } from '../../lib/storage.ts';
import { testEnv, testLogger } from '../../test/helpers.ts';

const USER_ID = '0193b3c4-0000-7000-8000-000000000001';

/** authenticate() only reads the user by id; no database needed for these routes. */
const prisma = {
  user: {
    findUnique: async () => ({
      id: USER_ID,
      role: 'CUSTOMER',
      status: 'ACTIVE',
      mustChangePassword: false,
    }),
  },
} as unknown as PrismaClient;

const storage = createStorage({
  cloudName: 'demo-cloud',
  apiKey: '123456789',
  apiSecret: 'test-secret',
  folder: 'mistri-test',
});

async function bearer() {
  const { token } = await signAccessToken(
    { userId: USER_ID, role: 'CUSTOMER' },
    testEnv.JWT_ACCESS_SECRET,
  );
  return `Bearer ${token}`;
}

describe('POST /api/v1/uploads/sign', () => {
  const app = createApp({ env: testEnv, logger: testLogger, prisma, storage });

  it('returns signed fields for the user and purpose', async () => {
    const res = await request(app)
      .post('/api/v1/uploads/sign')
      .set('Authorization', await bearer())
      .send({ purpose: 'AVATAR', contentType: 'image/webp', sizeBytes: 300_000 });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data.key).toMatch(new RegExp(`^avatars/${USER_ID}/`));
    expect(res.body.data.fields.public_id).toBe(`mistri-test/${res.body.data.key}`);
  });

  it('returns 400 for a file over the limit and a type not allowed for the purpose', async () => {
    const auth = await bearer();
    const tooBig = await request(app)
      .post('/api/v1/uploads/sign')
      .set('Authorization', auth)
      .send({ purpose: 'NID', contentType: 'image/jpeg', sizeBytes: 6 * 1024 * 1024 });
    expect(tooBig.status).toBe(400);
    expect(tooBig.body.error.details[0].path).toBe('body.sizeBytes');

    const video = await request(app)
      .post('/api/v1/uploads/sign')
      .set('Authorization', auth)
      .send({ purpose: 'NID', contentType: 'video/mp4', sizeBytes: 1000 });
    expect(video.status).toBe(400);
    expect(video.body.error.details[0].path).toBe('body.contentType');
  });

  it('lets only admins sign product photos', async () => {
    const customer = await request(app)
      .post('/api/v1/uploads/sign')
      .set('Authorization', await bearer())
      .send({ purpose: 'PRODUCT', contentType: 'image/jpeg', sizeBytes: 1000 });
    expect(customer.status).toBe(403);
    expect(customer.body.error.code).toBe('FORBIDDEN');

    const adminPrisma = {
      user: {
        findUnique: async () => ({
          id: USER_ID,
          role: 'ADMIN',
          status: 'ACTIVE',
          mustChangePassword: false,
        }),
      },
    } as unknown as PrismaClient;
    const { token } = await signAccessToken(
      { userId: USER_ID, role: 'ADMIN' },
      testEnv.JWT_ACCESS_SECRET,
    );
    const admin = await request(
      createApp({ env: testEnv, logger: testLogger, prisma: adminPrisma, storage }),
    )
      .post('/api/v1/uploads/sign')
      .set('Authorization', `Bearer ${token}`)
      .send({ purpose: 'PRODUCT', contentType: 'image/jpeg', sizeBytes: 1000 });
    expect(admin.status).toBe(200);
    expect(admin.body.data.key).toMatch(new RegExp(`^products/${USER_ID}/`));
  });

  it('returns 401 without a token', async () => {
    const res = await request(app)
      .post('/api/v1/uploads/sign')
      .send({ purpose: 'AVATAR', contentType: 'image/png', sizeBytes: 1000 });
    expect(res.status).toBe(401);
  });

  it('returns 503 when Cloudinary is not configured', async () => {
    const res = await request(createApp({ env: testEnv, logger: testLogger, prisma }))
      .post('/api/v1/uploads/sign')
      .set('Authorization', await bearer())
      .send({ purpose: 'AVATAR', contentType: 'image/png', sizeBytes: 1000 });
    expect(res.status).toBe(503);
  });
});

describe('loadEnv: Cloudinary keys', () => {
  const base = {
    DATABASE_URL: 'mysql://u:p@localhost:3306/db',
    JWT_ACCESS_SECRET: 'x'.repeat(32),
  };

  it('allows none of them outside production', () => {
    expect(loadEnv(base).CLOUDINARY_FOLDER).toBe('mistri-dev');
  });

  it('refuses only some of them, and none in production', () => {
    expect(() => loadEnv({ ...base, CLOUDINARY_CLOUD_NAME: 'demo' })).toThrow(/CLOUDINARY_API_KEY/);
    expect(() => loadEnv({ ...base, NODE_ENV: 'production' })).toThrow(/CLOUDINARY_API_SECRET/);
  });
});
