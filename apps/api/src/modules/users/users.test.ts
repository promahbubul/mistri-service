import type { PrismaClient } from '../../db/index.ts';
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

import { deletedPhone } from './users.service.ts';

// Fake numbers only (AGENTS.md hard rule 3).
const USER_PHONE = '+8801700000011';
const ADMIN_PHONE = '+8801700000012';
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
        data: { phone: USER_PHONE, name: 'Test User', role: 'CUSTOMER', passwordHash },
      })
    ).id;
    adminId = (
      await prisma.user.create({
        data: { phone: ADMIN_PHONE, name: 'Test Admin', role: 'ADMIN', passwordHash },
      })
    ).id;
  });

  async function login(phone: string, password = PASSWORD): Promise<Tokens> {
    const res = await request(app).post('/api/v1/auth/login').set(MOBILE).send({ phone, password });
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
        .set(bearer(await login(USER_PHONE)));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: userId, phone: USER_PHONE, role: 'CUSTOMER' });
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
        .set(bearer(await login(USER_PHONE)))
        .send({ name: '  নতুন নাম  ' });
      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('নতুন নাম');
    });

    it('returns 400 for an empty body and a malformed avatarKey', async () => {
      const tokens = await login(USER_PHONE);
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
      const tokens = await login(USER_PHONE);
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
      const adminKey = await signAvatar(await login(ADMIN_PHONE));
      const tokens = await login(USER_PHONE);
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
        .set(bearer(await login(USER_PHONE)))
        .send({ currentPassword: 'wrong-password', newPassword: 'brand-new-pass' });
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([
        { path: 'body.currentPassword', message: expect.any(String) },
      ]);
    });

    it('changes the password, ends every other session and keeps this device signed in', async () => {
      const phone = await login(USER_PHONE);
      const laptop = await login(USER_PHONE);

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

      await login(USER_PHONE, 'brand-new-pass');
      const old = await request(app)
        .post('/api/v1/auth/login')
        .send({ phone: USER_PHONE, password: PASSWORD });
      expect(old.status).toBe(401);

      const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: userId } });
      expect(audit).toMatchObject({ actorId: userId, action: 'USER_PASSWORD_CHANGED' });
    });
  });

  describe('DELETE /me', () => {
    const remove = (tokens: Tokens | null, body: object) => {
      const req = request(app).delete('/api/v1/me');
      return (tokens ? req.set(bearer(tokens)) : req).send(body);
    };

    it('wipes the account, ends every session and frees the phone', async () => {
      const phone = await login(USER_PHONE);
      const laptop = await login(USER_PHONE);

      const res = await remove(phone, { password: PASSWORD });
      expect(res.status).toBe(204);

      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user).toMatchObject({
        status: 'DELETED',
        name: null,
        passwordHash: null,
        avatarKey: null,
        phone: deletedPhone(userId),
      });
      expect(user.phone.length).toBeLessThanOrEqual(20);
      expect(await prisma.user.findUnique({ where: { phone: USER_PHONE } })).toBeNull();

      expect((await refresh(laptop)).status).toBe(401);
      expect((await request(app).get('/api/v1/me').set(bearer(phone))).status).toBe(401);
      const again = await request(app)
        .post('/api/v1/auth/login')
        .send({ phone: USER_PHONE, password: PASSWORD });
      expect(again.status).toBe(401);

      const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: userId } });
      expect(audit).toMatchObject({ actorId: userId, action: 'ACCOUNT_DELETED' });
    });

    it('returns 400 for a wrong or missing password and changes nothing', async () => {
      const tokens = await login(USER_PHONE);
      const wrong = await remove(tokens, { password: 'wrong-password' });
      expect(wrong.status).toBe(400);
      expect(wrong.body.error.details).toEqual([
        { path: 'body.password', message: expect.any(String) },
      ]);
      expect((await remove(tokens, {})).status).toBe(400);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(user.status).toBe('ACTIVE');
    });

    it('returns 401 without a token and 403 for staff', async () => {
      expect((await remove(null, { password: PASSWORD })).status).toBe(401);
      const res = await remove(await login(ADMIN_PHONE), { password: PASSWORD });
      expect(res.status).toBe(403);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: adminId } })).status).toBe(
        'ACTIVE',
      );
    });

    it('returns 409 while a booking is open', async () => {
      const tag = Date.now().toString(36);
      const skill = await prisma.skill.create({
        data: { slug: `del-${tag}`, nameBn: 'প্লাম্বার', nameEn: 'P' },
      });
      const area = await prisma.area.create({ data: { nameBn: `ক ${tag}`, type: 'UNION' } });
      try {
        await prisma.booking.create({
          data: {
            bookingNo: `D${tag.slice(-2)}-000001`,
            customerId: userId,
            skillId: skill.id,
            areaId: area.id,
            address: 'পরীক্ষার ঠিকানা',
            description: 'পরীক্ষার কাজের বিবরণ',
            scheduledAt: new Date(Date.now() + 24 * 3_600_000),
          },
        });
        const res = await remove(await login(USER_PHONE), { password: PASSWORD });
        expect(res.status).toBe(409);
        expect(res.body.error.code).toBe('ACCOUNT_HAS_OPEN_WORK');
        expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).status).toBe(
          'ACTIVE',
        );
      } finally {
        await prisma.booking.deleteMany({ where: { customerId: userId } });
        await prisma.skill.delete({ where: { id: skill.id } });
        await prisma.area.delete({ where: { id: area.id } });
      }
    });
  });

  describe('GET /admin/users', () => {
    const list = (tokens: Tokens, query: Record<string, string> = {}) =>
      request(app).get('/api/v1/admin/users').query(query).set(bearer(tokens));

    it('lists customers only, newest first, with their counts', async () => {
      await prisma.user.create({
        data: { phone: '+8801700000013', name: 'Second Customer', role: 'CUSTOMER' },
      });
      const res = await list(await login(ADMIN_PHONE));
      expect(res.status).toBe(200);
      expect(res.body.data.map((u: { phone: string }) => u.phone)).toEqual([
        '+8801700000013',
        USER_PHONE,
      ]);
      expect(res.body.data[1]).toMatchObject({
        id: userId,
        name: 'Test User',
        status: 'ACTIVE',
        bookingCount: 0,
        orderCount: 0,
      });
      expect(res.body.data[1]).not.toHaveProperty('passwordHash');
      expect(res.body.meta).toEqual({ nextCursor: null });
    });

    it('finds by name or phone and pages with a cursor', async () => {
      await prisma.user.create({
        data: { phone: '+8801700000013', name: 'Second Customer', role: 'CUSTOMER' },
      });
      const admin = await login(ADMIN_PHONE);
      const byName = await list(admin, { q: 'Second' });
      expect(byName.body.data).toHaveLength(1);
      const byPhone = await list(admin, { q: '00000011' });
      expect(byPhone.body.data.map((u: { id: string }) => u.id)).toEqual([userId]);

      const first = await list(admin, { limit: '1' });
      expect(first.body.data).toHaveLength(1);
      const next = await list(admin, { limit: '1', cursor: first.body.meta.nextCursor as string });
      expect(next.body.data.map((u: { id: string }) => u.id)).toEqual([userId]);
      expect(next.body.meta.nextCursor).toBeNull();
    });

    it('returns 400 for a bad limit or cursor, 401 without a token, 403 for a non-admin', async () => {
      const admin = await login(ADMIN_PHONE);
      expect((await list(admin, { limit: '0' })).status).toBe(400);
      expect((await list(admin, { cursor: 'nonsense' })).status).toBe(400);
      expect((await request(app).get('/api/v1/admin/users')).status).toBe(401);
      expect((await list(await login(USER_PHONE))).status).toBe(403);
    });
  });

  describe('POST /admin/users/:id/reset-password', () => {
    it('runs the whole forgotten-password flow', async () => {
      const userSession = await login(USER_PHONE);
      const admin = await login(ADMIN_PHONE);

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
            .send({ phone: USER_PHONE, password: PASSWORD })
        ).status,
      ).toBe(401);

      // 3. Logging in with the temporary password: only the password routes are open.
      const temp = await login(USER_PHONE, temporaryPassword);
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

    it('sets a typed password, still to be changed at the next login', async () => {
      const admin = await login(ADMIN_PHONE);
      const short = await resetPassword(admin, userId).send({ newPassword: 'abc' });
      expect(short.status).toBe(400);
      expect(short.body.error.details[0].path).toBe('body.newPassword');

      const reset = await resetPassword(admin, userId).send({ newPassword: 'typed-password-1' });
      expect(reset.status).toBe(200);
      expect(reset.body.data.temporaryPassword).toBe('typed-password-1');
      const temp = await login(USER_PHONE, 'typed-password-1');
      const me = await request(app).get('/api/v1/me').set(bearer(temp));
      expect(me.body.data.mustChangePassword).toBe(true);
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'USER_PASSWORD_RESET' },
      });
      expect(JSON.stringify(audit)).not.toContain('typed-password-1');
    });

    it('also lifts a login lock', async () => {
      await prisma.user.update({
        where: { id: userId },
        data: { lockedUntil: new Date(Date.now() + 60_000), failedLoginCount: 2 },
      });
      const reset = await resetPassword(await login(ADMIN_PHONE), userId);
      await login(USER_PHONE, reset.body.data.temporaryPassword as string);
    });

    it('returns 403 for a non-admin', async () => {
      const res = await resetPassword(await login(USER_PHONE), adminId);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 404 for an unknown user, 400 for a bad id and 400 for oneself', async () => {
      const admin = await login(ADMIN_PHONE);
      expect((await resetPassword(admin, '0190b5a0-0000-7000-8000-000000000000')).status).toBe(404);
      expect((await resetPassword(admin, 'not-a-uuid')).status).toBe(400);
      expect((await resetPassword(admin, adminId)).status).toBe(400);
    });
  });
});
