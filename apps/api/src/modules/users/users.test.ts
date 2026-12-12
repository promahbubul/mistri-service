import type { PrismaClient } from '@mistri/db';
import bcrypt from 'bcryptjs';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { createStorage, type CloudinaryAdmin } from '../../lib/storage.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

// Fake numbers only (AGENTS.md hard rule 3).
const USER_PHONE = '+8801700000011';
const ADMIN_PHONE = '+8801700000012';
const USER_EMAIL = 'user@example.com';
const ADMIN_EMAIL = 'admin@example.com';
const PASSWORD = 'correct-horse-1';
const MOBILE = { 'X-Client': 'mobile' };

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

const STORAGE_CONFIG = {
  cloudName: 'demo-cloud',
  apiKey: '123456789',
  apiSecret: 'test-secret',
  folder: 'mistri-test',
};

describe.skipIf(!testDatabaseUrl)('users (integration, TEST_DATABASE_URL)', () => {
  let prisma: PrismaClient;
  let app: Express;
  // Fake Cloudinary Admin API: every file "exists" as a small webp image.
  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async () => ({ bytes: 100_000, format: 'webp' })),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };
  let userId: string;
  let adminId: string;

  beforeAll(() => {
    prisma = createTestPrisma();
  });
  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await resetAuthTables(prisma);
    cloudinaryAdmin.resource.mockClear();
    cloudinaryAdmin.destroy.mockClear();
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage(STORAGE_CONFIG, cloudinaryAdmin),
    });
    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    userId = (
      await prisma.user.create({
        data: {
          phone: USER_PHONE,
          email: USER_EMAIL,
          emailVerifiedAt: new Date(),
          name: 'Test User',
          role: 'CUSTOMER',
          passwordHash,
        },
      })
    ).id;
    adminId = (
      await prisma.user.create({
        data: {
          phone: ADMIN_PHONE,
          email: ADMIN_EMAIL,
          emailVerifiedAt: new Date(),
          name: 'Test Admin',
          role: 'ADMIN',
          passwordHash,
        },
      })
    ).id;
  });

  async function login(email: string, password = PASSWORD): Promise<Tokens> {
    const res = await request(app).post('/api/v1/auth/login').set(MOBILE).send({ email, password });
    expect(res.status).toBe(200);
    return res.body.data as Tokens;
  }

  const bearer = (tokens: Tokens) => ({ Authorization: `Bearer ${tokens.accessToken}` });
  const refresh = (tokens: Tokens) =>
    request(app)
      .post('/api/v1/auth/refresh')
      .set(MOBILE)
      .send({ refreshToken: tokens.refreshToken });
  const resetPassword = (admin: Tokens, id: string) =>
    request(app).post(`/api/v1/admin/users/${id}/reset-password`).set(bearer(admin));

  describe('GET /me', () => {
    it('returns the signed-in user', async () => {
      const res = await request(app)
        .get('/api/v1/me')
        .set(bearer(await login(USER_EMAIL)));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        id: userId,
        email: USER_EMAIL,
        phone: USER_PHONE,
        role: 'CUSTOMER',
        twoFactorEnabled: false,
      });
      expect(res.body.data).not.toHaveProperty('passwordHash');
    });

    it('returns 401 without a token', async () => {
      expect((await request(app).get('/api/v1/me')).status).toBe(401);
    });
  });

  describe('PATCH /me', () => {
    it('updates the name', async () => {
      const res = await request(app)
        .patch('/api/v1/me')
        .set(bearer(await login(USER_EMAIL)))
        .send({ name: '  নতুন নাম  ' });
      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('নতুন নাম');
    });

    it('returns 400 for an empty body and a malformed avatarKey', async () => {
      const tokens = await login(USER_EMAIL);
      const empty = await request(app).patch('/api/v1/me').set(bearer(tokens)).send({});
      expect(empty.status).toBe(400);
      const avatar = await request(app)
        .patch('/api/v1/me')
        .set(bearer(tokens))
        .send({ avatarKey: 'avatars/abc' });
      expect(avatar.status).toBe(400);
    });

    async function signAvatar(tokens: Tokens): Promise<string> {
      const res = await request(app)
        .post('/api/v1/uploads/sign')
        .set(bearer(tokens))
        .send({ purpose: 'AVATAR', contentType: 'image/webp', sizeBytes: 100_000 });
      expect(res.status).toBe(200);
      return res.body.data.key as string;
    }

    it('sets an uploaded avatar, then replaces it and deletes the old file', async () => {
      const tokens = await login(USER_EMAIL);
      const first = await signAvatar(tokens);
      const set = await request(app)
        .patch('/api/v1/me')
        .set(bearer(tokens))
        .send({ avatarKey: first });
      expect(set.status).toBe(200);
      expect(set.body.data.avatarUrl).toBe(
        `https://res.cloudinary.com/demo-cloud/image/upload/mistri-test/${first}`,
      );
      expect(cloudinaryAdmin.destroy).not.toHaveBeenCalled();

      const second = await signAvatar(tokens);
      const replaced = await request(app)
        .patch('/api/v1/me')
        .set(bearer(tokens))
        .send({ avatarKey: second });
      expect(replaced.status).toBe(200);
      expect(replaced.body.data.avatarUrl).toContain(second);
      expect(cloudinaryAdmin.destroy).toHaveBeenCalledWith(`mistri-test/${first}`, {
        resourceType: 'image',
        type: 'upload',
      });
      // GET /me and login show the same URL.
      const me = await request(app).get('/api/v1/me').set(bearer(tokens));
      expect(me.body.data.avatarUrl).toContain(second);
    });

    it("refuses another user's avatar key and one that was never uploaded", async () => {
      const adminKey = await signAvatar(await login(ADMIN_EMAIL));
      const tokens = await login(USER_EMAIL);
      const stolen = await request(app)
        .patch('/api/v1/me')
        .set(bearer(tokens))
        .send({ avatarKey: adminKey });
      expect(stolen.status).toBe(400);
      expect(stolen.body.error.details[0].path).toBe('body.avatarKey');

      cloudinaryAdmin.resource.mockResolvedValue(null);
      const missing = await request(app)
        .patch('/api/v1/me')
        .set(bearer(tokens))
        .send({ avatarKey: await signAvatar(tokens) });
      expect(missing.status).toBe(400);
      cloudinaryAdmin.resource.mockResolvedValue({ bytes: 100_000, format: 'webp' });
    });
  });

  describe('POST /me/password', () => {
    it('returns 400 (not 401) for a wrong current password', async () => {
      const res = await request(app)
        .post('/api/v1/me/password')
        .set(bearer(await login(USER_EMAIL)))
        .send({ currentPassword: 'wrong-password', newPassword: 'brand-new-pass' });
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([
        { path: 'body.currentPassword', message: expect.any(String) },
      ]);
    });

    it('changes the password, ends every other session and keeps this device signed in', async () => {
      const phone = await login(USER_EMAIL);
      const laptop = await login(USER_EMAIL);

      const res = await request(app)
        .post('/api/v1/me/password')
        .set(MOBILE)
        .set(bearer(phone))
        .send({ currentPassword: PASSWORD, newPassword: 'brand-new-pass' });
      expect(res.status).toBe(200);
      const fresh = res.body.data as Tokens;

      expect((await refresh(laptop)).status).toBe(401);
      expect((await refresh(phone)).status).toBe(401);
      expect((await refresh(fresh)).status).toBe(200);

      await login(USER_EMAIL, 'brand-new-pass');
      const old = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: USER_EMAIL, password: PASSWORD });
      expect(old.status).toBe(401);

      const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: userId } });
      expect(audit).toMatchObject({ actorId: userId, action: 'USER_PASSWORD_CHANGED' });
    });
  });

  describe('PATCH /me/two-factor', () => {
    const setTwoFactor = (tokens: Tokens, enabled: boolean, password = PASSWORD) =>
      request(app).patch('/api/v1/me/two-factor').set(bearer(tokens)).send({ enabled, password });

    it('turns 2FA on, so login asks for a code, and off again', async () => {
      const tokens = await login(USER_EMAIL);
      const on = await setTwoFactor(tokens, true);
      expect(on.status).toBe(200);
      expect(on.body.data.twoFactorEnabled).toBe(true);

      const challenge = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: USER_EMAIL, password: PASSWORD });
      expect(challenge.body.data.twoFactorRequired).toBe(true);

      const off = await setTwoFactor(tokens, false);
      expect(off.body.data.twoFactorEnabled).toBe(false);
      await login(USER_EMAIL);

      const actions = await prisma.auditLog.findMany({
        where: { entityId: userId },
        orderBy: { createdAt: 'asc' },
        select: { action: true },
      });
      expect(actions.map((row) => row.action)).toEqual([
        'USER_TWO_FACTOR_ENABLED',
        'USER_TWO_FACTOR_DISABLED',
      ]);
    });

    it('needs the current password', async () => {
      const res = await setTwoFactor(await login(USER_EMAIL), true, 'wrong-password');
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].path).toBe('body.password');
      const stored = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(stored.twoFactorEnabled).toBe(false);
    });

    it('returns 400 for a missing field and 401 without a token', async () => {
      const tokens = await login(USER_EMAIL);
      expect(
        (
          await request(app)
            .patch('/api/v1/me/two-factor')
            .set(bearer(tokens))
            .send({ password: PASSWORD })
        ).status,
      ).toBe(400);
      expect(
        (await request(app).patch('/api/v1/me/two-factor').send({ enabled: true, password: 'x' }))
          .status,
      ).toBe(401);
    });
  });

  describe('POST /admin/users/:id/reset-password', () => {
    it('runs the whole forgotten-password flow', async () => {
      const userSession = await login(USER_EMAIL);
      const admin = await login(ADMIN_EMAIL);

      // 1. Admin resets: a temporary password, shown once and not cached.
      const reset = await resetPassword(admin, userId);
      expect(reset.status).toBe(200);
      expect(reset.headers['cache-control']).toBe('no-store');
      const temporaryPassword = reset.body.data.temporaryPassword as string;
      expect(temporaryPassword).toMatch(/^[a-zA-Z2-9]{10}$/);

      // 2. The user's old sessions and old password are gone.
      expect((await refresh(userSession)).status).toBe(401);
      expect(
        (
          await request(app)
            .post('/api/v1/auth/login')
            .send({ email: USER_EMAIL, password: PASSWORD })
        ).status,
      ).toBe(401);

      // 3. Logging in with the temporary password: only the password routes are open.
      const temp = await login(USER_EMAIL, temporaryPassword);
      const me = await request(app).get('/api/v1/me').set(bearer(temp));
      expect(me.body.data.mustChangePassword).toBe(true);
      expect(
        (await request(app).patch('/api/v1/me').set(bearer(temp)).send({ name: 'X Y' })).status,
      ).toBe(403);

      // 4. Setting a new password clears the flag and opens everything again.
      const changed = await request(app)
        .post('/api/v1/me/password')
        .set(MOBILE)
        .set(bearer(temp))
        .send({ currentPassword: temporaryPassword, newPassword: 'my-own-password' });
      expect(changed.status).toBe(200);
      expect(changed.body.data.user.mustChangePassword).toBe(false);
      const after = changed.body.data as Tokens;
      expect(
        (await request(app).patch('/api/v1/me').set(bearer(after)).send({ name: 'X Y' })).status,
      ).toBe(200);

      // 5. Audited, without the temporary password.
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'USER_PASSWORD_RESET' },
      });
      expect(audit).toMatchObject({ actorId: adminId, entity: 'User', entityId: userId });
      expect(JSON.stringify(audit)).not.toContain(temporaryPassword);
    });

    it('also lifts a login lock', async () => {
      await prisma.user.update({
        where: { id: userId },
        data: { lockedUntil: new Date(Date.now() + 60_000), failedLoginCount: 2 },
      });
      const reset = await resetPassword(await login(ADMIN_EMAIL), userId);
      await login(USER_EMAIL, reset.body.data.temporaryPassword as string);
    });

    it('returns 403 for a non-admin', async () => {
      const res = await resetPassword(await login(USER_EMAIL), adminId);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 404 for an unknown user, 400 for a bad id and 400 for oneself', async () => {
      const admin = await login(ADMIN_EMAIL);
      expect((await resetPassword(admin, '0190b5a0-0000-7000-8000-000000000000')).status).toBe(404);
      expect((await resetPassword(admin, 'not-a-uuid')).status).toBe(400);
      expect((await resetPassword(admin, adminId)).status).toBe(400);
    });
  });
});
