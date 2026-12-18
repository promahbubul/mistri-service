import type { PrismaClient } from '../../db/index.ts';
import bcrypt from 'bcryptjs';
import express, { type Express } from 'express';
import { SignJWT } from 'jose';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import { authorize, createAuthenticate, requireAuth } from '../../middlewares/authenticate.ts';
import { errorHandler } from '../../middlewares/error-handler.ts';
import { REFRESH_REUSE_GRACE_MS, signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

// Fake numbers only (AGENTS.md hard rule 3).
const PHONE = '+8801700000001';
const PASSWORD = 'correct-horse-1';
const MOBILE = { 'X-Client': 'mobile' };
const OTP = testEnv.DEFAULT_OTP;

describe.skipIf(!testDatabaseUrl)('auth (integration, TEST_DATABASE_URL)', () => {
  let prisma: PrismaClient;
  let app: Express;

  beforeAll(() => {
    prisma = createTestPrisma();
  });
  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await resetAuthTables(prisma);
    // A fresh app per test also gives a fresh per-IP rate limiter.
    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  async function createUser(
    data: {
      phone?: string;
      role?: 'CUSTOMER' | 'WORKER' | 'ADMIN';
      status?: 'ACTIVE' | 'BLOCKED';
      mustChangePassword?: boolean;
    } = {},
  ) {
    return prisma.user.create({
      data: {
        phone: data.phone ?? PHONE,
        name: 'Test User',
        role: data.role ?? 'CUSTOMER',
        status: data.status ?? 'ACTIVE',
        mustChangePassword: data.mustChangePassword ?? false,
        passwordHash: await bcrypt.hash(PASSWORD, 10),
      },
    });
  }

  const login = (password = PASSWORD, headers: Record<string, string> = MOBILE) =>
    request(app).post('/api/v1/auth/login').set(headers).send({ phone: PHONE, password });

  describe('POST /auth/register', () => {
    it('creates a CUSTOMER, returns tokens and sets the refresh cookie', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({ phone: '01700000001', name: 'রহিম', password: PASSWORD, otp: OTP });

      expect(res.status).toBe(201);
      expect(res.body.data.user).toMatchObject({
        phone: PHONE,
        name: 'রহিম',
        role: 'CUSTOMER',
        status: 'ACTIVE',
        mustChangePassword: false,
        avatarUrl: null,
      });
      expect(res.body.data.accessToken).toEqual(expect.any(String));
      // Web: the refresh token is only in the httpOnly cookie, never in the body.
      expect(res.body.data.refreshToken).toBeUndefined();
      const cookie = String(res.headers['set-cookie']);
      expect(cookie).toMatch(
        /mistri_rt=.+; Max-Age=\d+; Path=\/api\/v1\/auth; Expires=.+; HttpOnly; SameSite=Lax/,
      );

      const stored = await prisma.user.findUniqueOrThrow({ where: { phone: PHONE } });
      expect(stored.passwordHash).not.toContain(PASSWORD);
      expect(await bcrypt.compare(PASSWORD, stored.passwordHash ?? '')).toBe(true);
    });

    it('gives mobile clients the refresh token in the body', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .set(MOBILE)
        .send({ phone: PHONE, name: 'রহিম', password: PASSWORD, otp: OTP });
      expect(res.status).toBe(201);
      expect(res.body.data.refreshToken).toEqual(expect.any(String));
    });

    it('returns 409 for a phone that is already registered, in any format', async () => {
      await createUser();
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({ phone: '01700-000001', name: 'করিম', password: PASSWORD, otp: OTP });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('PHONE_ALREADY_REGISTERED');
    });

    it('returns 400 for a short password and a bad phone', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({ phone: '12345', name: 'রহিম', password: '123', otp: OTP });
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual([
        'body.phone',
        'body.password',
      ]);
    });

    it('refuses a missing or wrong OTP and creates nothing', async () => {
      const missing = await request(app)
        .post('/api/v1/auth/register')
        .send({ phone: PHONE, name: 'রহিম', password: PASSWORD });
      expect(missing.status).toBe(400);
      expect(missing.body.error.details[0].path).toBe('body.otp');

      const wrong = await request(app)
        .post('/api/v1/auth/register')
        .send({ phone: PHONE, name: 'রহিম', password: PASSWORD, otp: '000000' });
      expect(wrong.status).toBe(400);
      expect(wrong.body.error).toMatchObject({
        code: 'INVALID_OTP',
        details: [{ path: 'body.otp', message: 'OTP ভুল' }],
      });
      expect(await prisma.user.count()).toBe(0);
    });
  });

  describe('POST /auth/otp', () => {
    it('answers for a new phone when signing up and a known one when resetting', async () => {
      const register = await request(app)
        .post('/api/v1/auth/otp')
        .send({ phone: PHONE, purpose: 'REGISTER' });
      expect(register.status).toBe(200);
      expect(register.body.data).toEqual({ sent: false });

      await createUser();
      const reset = await request(app)
        .post('/api/v1/auth/otp')
        .send({ phone: '01700000001', purpose: 'RESET_PASSWORD' });
      expect(reset.status).toBe(200);
    });

    it('says at once when the phone cannot be used', async () => {
      const unknown = await request(app)
        .post('/api/v1/auth/otp')
        .send({ phone: PHONE, purpose: 'RESET_PASSWORD' });
      expect(unknown.status).toBe(404);

      await createUser();
      const taken = await request(app)
        .post('/api/v1/auth/otp')
        .send({ phone: PHONE, purpose: 'REGISTER' });
      expect(taken.status).toBe(409);
      expect(taken.body.error.code).toBe('PHONE_ALREADY_REGISTERED');
    });

    it('returns 400 for a bad phone or purpose', async () => {
      const res = await request(app)
        .post('/api/v1/auth/otp')
        .send({ phone: '12345', purpose: 'LOGIN' });
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual([
        'body.phone',
        'body.purpose',
      ]);
    });
  });

  describe('SMS OTP (decision 0009)', () => {
    let texts: { to: string; text: string }[];
    let failSms: boolean;
    let smsApp: Express;
    const lastCode = () => texts.at(-1)?.text.match(/\d{6}/)?.[0] ?? '';
    const askOtp = (purpose: 'REGISTER' | 'RESET_PASSWORD') =>
      request(smsApp).post('/api/v1/auth/otp').send({ phone: PHONE, purpose });
    const register = (otp: string) =>
      request(smsApp)
        .post('/api/v1/auth/register')
        .set(MOBILE)
        .send({ phone: PHONE, name: 'Test User', password: PASSWORD, otp });

    beforeEach(() => {
      texts = [];
      failSms = false;
      smsApp = createApp({
        env: testEnv,
        logger: testLogger,
        prisma,
        sms: {
          send: async (to, text) => {
            if (failSms) throw new Error('gateway down');
            texts.push({ to, text });
          },
        },
      });
    });

    it('sends a code by SMS that signs up once, and keeps only its hash', async () => {
      const sent = await askOtp('REGISTER');
      expect(sent.status).toBe(200);
      expect(sent.body.data).toEqual({ sent: true, resendAfterSeconds: 120, sendsLeft: 2 });
      expect(texts).toEqual([{ to: PHONE, text: expect.stringMatching(/OTP is \d{6}$/) }]);
      const row = await prisma.otpCode.findFirstOrThrow({ where: { phone: PHONE } });
      expect(row.codeHash).not.toContain(lastCode());

      expect(
        (await register(testEnv.DEFAULT_OTP === lastCode() ? '999999' : testEnv.DEFAULT_OTP))
          .status,
      ).toBe(400);
      const ok = await register(lastCode());
      expect(ok.status).toBe(201);
      expect(
        (await prisma.otpCode.findFirstOrThrow({ where: { phone: PHONE } })).consumedAt,
      ).not.toBeNull();
    });

    it('does not take a code for another purpose, and stops after too many wrong tries', async () => {
      await createUser();
      await askOtp('RESET_PASSWORD');
      const code = lastCode();
      await prisma.user.deleteMany();
      expect((await register(code)).body.error.code).toBe('INVALID_OTP');

      await prisma.otpCode.deleteMany();
      await askOtp('REGISTER');
      const right = lastCode();
      const wrong = right === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i += 1) expect((await register(wrong)).status).toBe(400);
      const locked = await register(right);
      expect(locked.status).toBe(400);
      expect(locked.body.error.message).toContain('মেয়াদ শেষ');
    });

    it('refuses an expired code', async () => {
      await askOtp('REGISTER');
      await prisma.otpCode.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      expect((await register(lastCode())).status).toBe(400);
    });

    it('waits between codes for the same phone', async () => {
      expect((await askOtp('REGISTER')).status).toBe(200);
      const again = await askOtp('REGISTER');
      expect(again.status).toBe(429);
      expect(again.body.error.code).toBe('OTP_RESEND_TOO_SOON');
      expect(texts).toHaveLength(1);
    });

    it('sends at most 3 codes a day for a phone and purpose, then points to support', async () => {
      const age = async () =>
        prisma.otpCode.updateMany({ data: { createdAt: new Date(Date.now() - 3 * 60_000) } });
      expect((await askOtp('REGISTER')).body.data.sendsLeft).toBe(2);
      await age();
      expect((await askOtp('REGISTER')).body.data.sendsLeft).toBe(1);
      await age();
      expect((await askOtp('REGISTER')).body.data.sendsLeft).toBe(0);
      await age();
      const fourth = await askOtp('REGISTER');
      expect(fourth.status).toBe(429);
      expect(fourth.body.error.code).toBe('OTP_LIMIT_REACHED');
      expect(texts).toHaveLength(3);
    });

    it('allows 3 forgotten-password requests a month; resends do not count again', async () => {
      await createUser();
      const now = Date.now();
      // Three earlier requests this month, each more than 30 minutes apart.
      for (const minutesAgo of [35, 70, 105]) {
        await prisma.smsLog.create({
          data: {
            phone: PHONE,
            purpose: 'OTP_RESET_PASSWORD',
            status: 'SENT',
            createdAt: new Date(now - minutesAgo * 60_000),
          },
        });
      }
      const res = await askOtp('RESET_PASSWORD');
      expect(res.status).toBe(429);
      expect(res.body.error.code).toBe('RESET_LIMIT_REACHED');

      // A resend inside the last request (under 30 minutes later) is still allowed.
      await prisma.smsLog.updateMany({
        where: { createdAt: { gt: new Date(now - 40 * 60_000) } },
        data: { createdAt: new Date(now - 10 * 60_000) },
      });
      expect((await askOtp('RESET_PASSWORD')).status).toBe(200);
    });

    it('ends the text with the WebOTP line when a domain is set', async () => {
      smsApp = createApp({
        env: { ...testEnv, OTP_WEB_DOMAIN: 'example.com' },
        logger: testLogger,
        prisma,
        sms: { send: async (to, text) => void texts.push({ to, text }) },
      });
      await askOtp('REGISTER');
      expect(texts[0]?.text).toMatch(/^Your Mistri 24\/7 OTP is (\d{6})\n\n@example\.com #\1$/);
    });

    it('answers 502 and keeps no code when the SMS could not be sent', async () => {
      failSms = true;
      const res = await askOtp('REGISTER');
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('SMS_SEND_FAILED');
      expect(await prisma.otpCode.count()).toBe(0);
    });
  });

  describe('POST /auth/password/reset', () => {
    const NEW_PASSWORD = 'new-horse-2';
    const reset = (body: Record<string, string>) =>
      request(app).post('/api/v1/auth/password/reset').set(MOBILE).send(body);

    it('sets the new password, ends old sessions, unlocks and signs in, for any role', async () => {
      const admin = await createUser({ role: 'ADMIN', mustChangePassword: true });
      const old = await login();
      await prisma.user.update({
        where: { id: admin.id },
        data: { failedLoginCount: 3, lockedUntil: new Date(Date.now() + 60_000) },
      });

      const res = await reset({ phone: PHONE, otp: OTP, newPassword: NEW_PASSWORD });
      expect(res.status).toBe(200);
      expect(res.body.data.user).toMatchObject({ role: 'ADMIN', mustChangePassword: false });
      expect(res.body.data.refreshToken).toEqual(expect.any(String));

      const stale = await request(app)
        .post('/api/v1/auth/refresh')
        .set(MOBILE)
        .send({ refreshToken: old.body.data.refreshToken });
      expect(stale.status).toBe(401);
      expect((await login()).status).toBe(401);
      expect(
        (
          await request(app)
            .post('/api/v1/auth/login')
            .send({ phone: PHONE, password: NEW_PASSWORD })
        ).status,
      ).toBe(200);
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'USER_PASSWORD_RESET_OTP' },
      });
      expect(audit).toMatchObject({ actorId: admin.id, entity: 'User', entityId: admin.id });
      expect(JSON.stringify(audit)).not.toContain(NEW_PASSWORD);
    });

    it('refuses a wrong OTP and keeps the old password', async () => {
      await createUser();
      const res = await reset({ phone: PHONE, otp: '000000', newPassword: NEW_PASSWORD });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_OTP');
      expect((await login()).status).toBe(200);
    });

    it('returns 404 for an unknown phone and 403 for a blocked account', async () => {
      const unknown = await reset({ phone: PHONE, otp: OTP, newPassword: NEW_PASSWORD });
      expect(unknown.status).toBe(404);

      await createUser({ status: 'BLOCKED' });
      const blocked = await reset({ phone: PHONE, otp: OTP, newPassword: NEW_PASSWORD });
      expect(blocked.status).toBe(403);
      expect(blocked.body.error.code).toBe('USER_BLOCKED');
    });

    it('returns 400 for a short new password', async () => {
      const res = await reset({ phone: PHONE, otp: OTP, newPassword: '123' });
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].path).toBe('body.newPassword');
    });
  });

  describe('POST /auth/login', () => {
    it('logs in with the right password and resets the failure counter', async () => {
      await createUser();
      await prisma.user.update({ where: { phone: PHONE }, data: { failedLoginCount: 3 } });

      const res = await login();
      expect(res.status).toBe(200);
      expect(res.body.data.user.phone).toBe(PHONE);
      const stored = await prisma.user.findUniqueOrThrow({ where: { phone: PHONE } });
      expect(stored.failedLoginCount).toBe(0);
      expect(stored.lastLoginAt).not.toBeNull();
    });

    it('gives the same 401 for a wrong password and an unknown phone', async () => {
      await createUser();
      const wrongPassword = await login('wrong-password');
      const unknownPhone = await request(app)
        .post('/api/v1/auth/login')
        .send({ phone: '01700000099', password: PASSWORD });

      expect(wrongPassword.status).toBe(401);
      expect(unknownPhone.status).toBe(401);
      expect(wrongPassword.body).toEqual(unknownPhone.body);
      expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('locks the account after 5 wrong passwords, even for the right one', async () => {
      await createUser();
      for (let i = 0; i < 5; i++) {
        expect((await login('wrong-password')).status).toBe(401);
      }
      const locked = await login();
      expect(locked.status).toBe(429);
      expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');

      // Once the lock has passed, the right password works again.
      await prisma.user.update({
        where: { phone: PHONE },
        data: { lockedUntil: new Date(Date.now() - 1000) },
      });
      expect((await login()).status).toBe(200);
    });

    it('refuses a blocked user only after a correct password', async () => {
      await createUser({ status: 'BLOCKED' });
      expect((await login('wrong-password')).body.error.code).toBe('INVALID_CREDENTIALS');
      const res = await login();
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('USER_BLOCKED');
    });
  });

  describe('POST /auth/refresh', () => {
    it('rotates the token, and replaying the old one revokes the whole family', async () => {
      await createUser();
      const first = (await login()).body.data.refreshToken as string;

      const rotated = await request(app)
        .post('/api/v1/auth/refresh')
        .set(MOBILE)
        .send({ refreshToken: first });
      expect(rotated.status).toBe(200);
      const second = rotated.body.data.refreshToken as string;
      expect(second).not.toBe(first);

      // Replay of the old token after the grace window: refused, and the new one dies with it.
      await prisma.refreshToken.updateMany({
        where: { replacedBy: { not: null } },
        data: { revokedAt: new Date(Date.now() - REFRESH_REUSE_GRACE_MS - 1000) },
      });
      const replay = await request(app)
        .post('/api/v1/auth/refresh')
        .set(MOBILE)
        .send({ refreshToken: first });
      expect(replay.status).toBe(401);
      const afterReplay = await request(app)
        .post('/api/v1/auth/refresh')
        .set(MOBILE)
        .send({ refreshToken: second });
      expect(afterReplay.status).toBe(401);
    });

    const refreshWith = (refreshToken: string) =>
      request(app).post('/api/v1/auth/refresh').set(MOBILE).send({ refreshToken });

    it('refuses a token rotated moments ago without revoking the family (second tab)', async () => {
      await createUser();
      const first = (await login()).body.data.refreshToken as string;
      const rotated = await refreshWith(first);
      expect(rotated.status).toBe(200);

      expect((await refreshWith(first)).status).toBe(401);
      expect((await refreshWith(rotated.body.data.refreshToken as string)).status).toBe(200);
    });

    it('keeps the session when two refreshes with the same token race', async () => {
      await createUser();
      const first = (await login()).body.data.refreshToken as string;

      const results = await Promise.all([refreshWith(first), refreshWith(first)]);
      const winners = results.filter((res) => res.status === 200);
      expect(winners).toHaveLength(1);
      expect(results.map((res) => res.status).sort()).toEqual([200, 401]);
      const winner = winners[0];
      if (!winner) throw new Error('no winner');
      expect((await refreshWith(winner.body.data.refreshToken as string)).status).toBe(200);
    });

    it('works with the cookie for web clients', async () => {
      await createUser();
      const agent = request.agent(app);
      expect(
        (await agent.post('/api/v1/auth/login').send({ phone: PHONE, password: PASSWORD })).status,
      ).toBe(200);
      const res = await agent.post('/api/v1/auth/refresh');
      expect(res.status).toBe(200);
      expect(res.body.data.refreshToken).toBeUndefined();
    });

    it('returns 401 without a token, for an unknown token and for an expired one', async () => {
      await createUser();
      expect((await request(app).post('/api/v1/auth/refresh')).status).toBe(401);
      expect(
        (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: 'nope' })).status,
      ).toBe(401);

      const token = (await login()).body.data.refreshToken as string;
      await prisma.refreshToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      expect(
        (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: token })).status,
      ).toBe(401);
    });
  });

  describe('POST /auth/logout', () => {
    it('revokes the session and clears the cookie', async () => {
      await createUser();
      const token = (await login()).body.data.refreshToken as string;

      const res = await request(app).post('/api/v1/auth/logout').send({ refreshToken: token });
      expect(res.status).toBe(204);
      expect(String(res.headers['set-cookie'])).toMatch(/mistri_rt=;/);
      expect(
        (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: token })).status,
      ).toBe(401);
    });

    it('returns 204 with nothing to revoke', async () => {
      expect((await request(app).post('/api/v1/auth/logout')).status).toBe(204);
    });
  });

  describe('authenticate() and authorize()', () => {
    // Probe routes wired like the real app: pino-http first, errorHandler last.
    function probeApp(): Express {
      const authenticate = createAuthenticate({ prisma, env: testEnv });
      const probe = express();
      probe.use(pinoHttp({ logger: testLogger }));
      probe.get('/me-like', authenticate({ allowMustChangePassword: true }), (req, res) => {
        res.json({ data: requireAuth(req) });
      });
      probe.get('/any', authenticate(), (_req, res) => {
        res.json({ data: 'ok' });
      });
      probe.get('/admin-only', authenticate(), authorize('ADMIN'), (_req, res) => {
        res.json({ data: 'ok' });
      });
      probe.use(errorHandler);
      return probe;
    }

    async function bearer(userId: string, role: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER') {
      const { token } = await signAccessToken({ userId, role }, testEnv.JWT_ACCESS_SECRET);
      return `Bearer ${token}`;
    }

    it('returns 401 without a token and with a malformed one', async () => {
      const probe = probeApp();
      expect((await request(probe).get('/any')).status).toBe(401);
      const bad = await request(probe).get('/any').set('Authorization', 'Bearer not-a-jwt');
      expect(bad.status).toBe(401);
      expect(bad.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('returns 401 for a token signed with another key or another algorithm', async () => {
      const user = await createUser();
      const probe = probeApp();
      const forged = await new SignJWT({ role: 'ADMIN' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setIssuer('mistri-api')
        .setAudience('mistri-app')
        .setExpirationTime('15m')
        .sign(new TextEncoder().encode('some-other-secret-that-is-long-enough-1234'));
      expect(
        (await request(probe).get('/any').set('Authorization', `Bearer ${forged}`)).status,
      ).toBe(401);

      const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
      const body = Buffer.from(
        JSON.stringify({ sub: user.id, iss: 'mistri-api', aud: 'mistri-app' }),
      ).toString('base64url');
      const unsigned = `${header}.${body}.`;
      expect(
        (await request(probe).get('/any').set('Authorization', `Bearer ${unsigned}`)).status,
      ).toBe(401);
    });

    it('accepts a valid token and exposes the user', async () => {
      const user = await createUser();
      const res = await request(probeApp())
        .get('/me-like')
        .set('Authorization', await bearer(user.id));
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        userId: user.id,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        mustChangePassword: false,
      });
    });

    it('returns 403 for the wrong role and lets the right role through', async () => {
      const customer = await createUser();
      const admin = await createUser({ phone: '+8801700000002', role: 'ADMIN' });
      const probe = probeApp();

      const denied = await request(probe)
        .get('/admin-only')
        .set('Authorization', await bearer(customer.id));
      expect(denied.status).toBe(403);
      expect(denied.body.error.code).toBe('FORBIDDEN');
      const allowed = await request(probe)
        .get('/admin-only')
        .set('Authorization', await bearer(admin.id, 'ADMIN'));
      expect(allowed.status).toBe(200);
    });

    it('uses the role from the database, not the one in the token', async () => {
      const customer = await createUser();
      const res = await request(probeApp())
        .get('/admin-only')
        .set('Authorization', await bearer(customer.id, 'ADMIN'));
      expect(res.status).toBe(403);
    });

    it('stops a user blocked after the token was issued', async () => {
      const user = await createUser();
      const authorization = await bearer(user.id);
      await prisma.user.update({ where: { id: user.id }, data: { status: 'BLOCKED' } });
      const res = await request(probeApp()).get('/any').set('Authorization', authorization);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('USER_BLOCKED');
    });

    it('allows only the password routes while mustChangePassword is set', async () => {
      const user = await createUser({ mustChangePassword: true });
      const authorization = await bearer(user.id);
      const probe = probeApp();
      expect((await request(probe).get('/any').set('Authorization', authorization)).status).toBe(
        403,
      );
      expect(
        (await request(probe).get('/me-like').set('Authorization', authorization)).status,
      ).toBe(200);
    });
  });
});
