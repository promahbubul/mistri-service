import type { PrismaClient } from '@mistri/db';
import bcrypt from 'bcryptjs';
import express, { type Express } from 'express';
import { SignJWT } from 'jose';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import type { MailMessage, Mailer } from '../../lib/mailer.ts';
import { AppError } from '../../shared/app-error.ts';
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

// Fake numbers and addresses only (AGENTS.md hard rule 3).
const PHONE = '+8801700000001';
const EMAIL = 'rahim@example.com';
const PASSWORD = 'correct-horse-1';
const MOBILE = { 'X-Client': 'mobile' };

describe.skipIf(!testDatabaseUrl)('auth (integration, TEST_DATABASE_URL)', () => {
  let prisma: PrismaClient;
  let app: Express;
  // Fake mailer: keeps what would have been sent.
  let sent: MailMessage[];
  let mailFails: boolean;
  const mailer: Mailer = {
    enabled: true,
    send: async (message) => {
      if (mailFails) throw new AppError(503, 'EMAIL_SEND_FAILED', 'ইমেইল পাঠানো যায়নি');
      sent.push(message);
    },
  };

  /** The 6-digit code in the last email. */
  function lastCode(): string {
    const code = /\b(\d{6})\b/.exec(sent.at(-1)?.text ?? '')?.[1];
    if (!code) throw new Error('no code was emailed');
    return code;
  }

  /** Pretend every code was created long ago, so the resend cooldown has passed. */
  async function passCooldown() {
    await prisma.emailOtp.updateMany({ data: { createdAt: new Date(Date.now() - 5 * 60_000) } });
  }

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
    sent = [];
    mailFails = false;
    app = createApp({ env: testEnv, logger: testLogger, prisma, mailer });
  });

  async function createUser(
    data: {
      phone?: string;
      email?: string;
      role?: 'CUSTOMER' | 'WORKER' | 'ADMIN';
      status?: 'ACTIVE' | 'BLOCKED';
      mustChangePassword?: boolean;
      verified?: boolean;
      twoFactorEnabled?: boolean;
    } = {},
  ) {
    return prisma.user.create({
      data: {
        phone: data.phone ?? PHONE,
        email: data.email ?? EMAIL,
        emailVerifiedAt: data.verified === false ? null : new Date(),
        twoFactorEnabled: data.twoFactorEnabled ?? false,
        name: 'Test User',
        role: data.role ?? 'CUSTOMER',
        status: data.status ?? 'ACTIVE',
        mustChangePassword: data.mustChangePassword ?? false,
        passwordHash: await bcrypt.hash(PASSWORD, 10),
      },
    });
  }

  const login = (password = PASSWORD, headers: Record<string, string> = MOBILE) =>
    request(app).post('/api/v1/auth/login').set(headers).send({ email: EMAIL, password });

  const register = (body: Record<string, string> = {}) =>
    request(app)
      .post('/api/v1/auth/register')
      .send({ email: EMAIL, phone: PHONE, name: 'রহিম', password: PASSWORD, ...body });

  const verifyEmail = (code: string, headers: Record<string, string> = {}) =>
    request(app).post('/api/v1/auth/verify-email').set(headers).send({ email: EMAIL, code });

  describe('POST /auth/register and /auth/verify-email', () => {
    it('creates an unverified CUSTOMER and emails a code, without a session', async () => {
      const res = await register({ email: '  Rahim@Example.COM ' });

      expect(res.status).toBe(201);
      expect(res.body.data).toEqual({
        email: EMAIL,
        expiresAt: expect.any(String),
        resendAvailableAt: expect.any(String),
      });
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(sent).toHaveLength(1);
      expect(sent[0]?.to).toBe(EMAIL);

      const stored = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
      expect(stored).toMatchObject({ role: 'CUSTOMER', phone: PHONE, emailVerifiedAt: null });
      expect(await bcrypt.compare(PASSWORD, stored.passwordHash ?? '')).toBe(true);
      // Only a hash of the code is stored.
      const otp = await prisma.emailOtp.findFirstOrThrow({ where: { userId: stored.id } });
      expect(otp.purpose).toBe('SIGNUP');
      expect(otp.codeHash).not.toContain(lastCode());
    });

    it('activates the account with the code and signs in', async () => {
      await register();
      const res = await verifyEmail(lastCode(), MOBILE);

      expect(res.status).toBe(200);
      expect(res.body.data.user).toMatchObject({
        email: EMAIL,
        phone: PHONE,
        name: 'রহিম',
        role: 'CUSTOMER',
        status: 'ACTIVE',
        twoFactorEnabled: false,
        mustChangePassword: false,
      });
      expect(res.body.data.refreshToken).toEqual(expect.any(String));
      expect(String(res.headers['set-cookie'])).toMatch(
        /mistri_rt=.+; Max-Age=\d+; Path=\/api\/v1\/auth; Expires=.+; HttpOnly; SameSite=Lax/,
      );
      const stored = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
      expect(stored.emailVerifiedAt).not.toBeNull();

      // The code works once, and login now works.
      expect((await verifyEmail(lastCode())).body.error.code).toBe('OTP_INVALID');
      expect((await login()).status).toBe(200);
    });

    it('counts wrong codes and kills the code after 5', async () => {
      await register();
      const code = lastCode();
      const wrong = code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 4; i++) {
        const res = await verifyEmail(wrong);
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('OTP_INVALID');
      }
      const fifth = await verifyEmail(wrong);
      expect(fifth.status).toBe(429);
      expect(fifth.body.error.code).toBe('OTP_TOO_MANY_ATTEMPTS');
      expect((await verifyEmail(code)).status).toBe(429);
    });

    it('refuses an expired code', async () => {
      await register();
      await prisma.emailOtp.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      const res = await verifyEmail(lastCode());
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('OTP_EXPIRED');
    });

    it('returns 409 for a verified email, and for a phone used by another account', async () => {
      await createUser();
      const sameEmail = await register({ phone: '01700000002' });
      expect(sameEmail.status).toBe(409);
      expect(sameEmail.body.error.code).toBe('EMAIL_ALREADY_REGISTERED');

      const samePhone = await register({ email: 'karim@example.com', phone: '01700-000001' });
      expect(samePhone.status).toBe(409);
      expect(samePhone.body.error.code).toBe('PHONE_ALREADY_REGISTERED');
      expect(sent).toHaveLength(0);
    });

    it('lets an unverified email register again with new details and a new code', async () => {
      await register();
      const first = lastCode();
      await passCooldown();

      const again = await register({ name: 'করিম', password: 'another-pass-2' });
      expect(again.status).toBe(201);
      expect(await prisma.user.count()).toBe(1);
      const second = lastCode();
      if (first !== second) {
        expect((await verifyEmail(first)).status).toBe(400);
      }
      const verified = await verifyEmail(second);
      expect(verified.status).toBe(200);
      expect(verified.body.data.user.name).toBe('করিম');
    });

    it('returns 400 for a bad email, a bad phone and a short password', async () => {
      const res = await register({ email: 'not-an-email', phone: '12345', password: '123' });
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
        'body.email',
        'body.password',
        'body.phone',
      ]);
    });

    it('returns 503 when the email cannot be sent, and allows a resend at once', async () => {
      mailFails = true;
      const res = await register();
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('EMAIL_SEND_FAILED');
      expect(await prisma.emailOtp.count()).toBe(0);

      mailFails = false;
      const resend = await request(app)
        .post('/api/v1/auth/resend-otp')
        .send({ email: EMAIL, purpose: 'SIGNUP' });
      expect(resend.status).toBe(200);
      expect((await verifyEmail(lastCode())).status).toBe(200);
    });
  });

  describe('POST /auth/resend-otp', () => {
    const resend = (email = EMAIL, purpose = 'SIGNUP') =>
      request(app).post('/api/v1/auth/resend-otp').send({ email, purpose });

    it('waits for the cooldown, then sends a new code that replaces the old one', async () => {
      await register();
      const first = lastCode();

      const tooSoon = await resend();
      expect(tooSoon.status).toBe(429);
      expect(tooSoon.body.error.code).toBe('OTP_RESEND_TOO_SOON');

      await passCooldown();
      expect((await resend()).status).toBe(200);
      const second = lastCode();
      if (first !== second) expect((await verifyEmail(first)).status).toBe(400);
      expect((await verifyEmail(second)).status).toBe(200);
    });

    it('gives the same answer for an unknown or already verified email, and sends nothing', async () => {
      await createUser();
      const unknown = await resend('nobody@example.com');
      const verified = await resend(EMAIL);
      expect(unknown.status).toBe(200);
      expect(verified.status).toBe(200);
      expect(Object.keys(unknown.body.data)).toEqual(Object.keys(verified.body.data));
      expect(sent).toHaveLength(0);
    });

    it('stops after 10 codes a day', async () => {
      await register();
      for (let i = 0; i < 9; i++) {
        await passCooldown();
        expect((await resend()).status).toBe(200);
      }
      await passCooldown();
      const res = await resend();
      expect(res.status).toBe(429);
      expect(res.body.error.code).toBe('OTP_DAILY_LIMIT');
    });

    it('returns 400 for a purpose that cannot be resent here', async () => {
      expect((await resend(EMAIL, 'LOGIN_2FA')).status).toBe(400);
    });
  });

  describe('POST /auth/login', () => {
    it('logs in with email and password and resets the failure counter', async () => {
      await createUser();
      await prisma.user.update({ where: { email: EMAIL }, data: { failedLoginCount: 3 } });

      const res = await request(app)
        .post('/api/v1/auth/login')
        .set(MOBILE)
        .send({ email: 'RAHIM@example.com', password: PASSWORD });
      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe(EMAIL);
      const stored = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
      expect(stored.failedLoginCount).toBe(0);
      expect(stored.lastLoginAt).not.toBeNull();
    });

    it('gives the same 401 for a wrong password and an unknown email', async () => {
      await createUser();
      const wrongPassword = await login('wrong-password');
      const unknownEmail = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@example.com', password: PASSWORD });

      expect(wrongPassword.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(wrongPassword.body).toEqual(unknownEmail.body);
      expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('no longer accepts a phone number', async () => {
      await createUser();
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ phone: PHONE, password: PASSWORD });
      expect(res.status).toBe(400);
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
        where: { email: EMAIL },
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

    it('refuses an unverified email only after a correct password', async () => {
      await createUser({ verified: false });
      expect((await login('wrong-password')).body.error.code).toBe('INVALID_CREDENTIALS');
      const res = await login();
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
    });
  });

  describe('login with 2FA (POST /auth/login/2fa)', () => {
    const secondStep = (challengeToken: string, code: string) =>
      request(app).post('/api/v1/auth/login/2fa').set(MOBILE).send({ challengeToken, code });

    it('emails a code instead of signing in, and the code finishes the login once', async () => {
      await createUser({ twoFactorEnabled: true });
      const first = await login();

      expect(first.status).toBe(200);
      expect(first.body.data).toEqual({
        twoFactorRequired: true,
        challengeToken: expect.any(String),
        email: EMAIL,
        expiresAt: expect.any(String),
        resendAvailableAt: expect.any(String),
      });
      expect(first.body.data.accessToken).toBeUndefined();
      expect(first.headers['set-cookie']).toBeUndefined();
      expect(sent).toHaveLength(1);

      const challengeToken = first.body.data.challengeToken as string;
      const done = await secondStep(challengeToken, lastCode());
      expect(done.status).toBe(200);
      expect(done.body.data.accessToken).toEqual(expect.any(String));
      expect(done.body.data.refreshToken).toEqual(expect.any(String));

      const replay = await secondStep(challengeToken, lastCode());
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe('TWO_FACTOR_CHALLENGE_INVALID');
    });

    it('needs the right password before any code is sent', async () => {
      await createUser({ twoFactorEnabled: true });
      expect((await login('wrong-password')).status).toBe(401);
      expect(sent).toHaveLength(0);
    });

    it('counts wrong codes and ends the challenge after 5', async () => {
      await createUser({ twoFactorEnabled: true });
      const challengeToken = (await login()).body.data.challengeToken as string;
      const code = lastCode();
      const wrong = code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 4; i++) {
        expect((await secondStep(challengeToken, wrong)).body.error.code).toBe('OTP_INVALID');
      }
      expect((await secondStep(challengeToken, wrong)).status).toBe(429);
      expect((await secondStep(challengeToken, code)).status).toBe(429);
    });

    it('returns 401 for an unknown or expired challenge', async () => {
      await createUser({ twoFactorEnabled: true });
      expect((await secondStep('made-up-token', '123456')).status).toBe(401);

      const challengeToken = (await login()).body.data.challengeToken as string;
      await prisma.emailOtp.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      const res = await secondStep(challengeToken, lastCode());
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('TWO_FACTOR_CHALLENGE_INVALID');
    });

    it('resends a new code for the same challenge after the cooldown', async () => {
      await createUser({ twoFactorEnabled: true });
      const challengeToken = (await login()).body.data.challengeToken as string;
      const first = lastCode();
      const resend = () =>
        request(app).post('/api/v1/auth/login/2fa/resend').send({ challengeToken });

      expect((await resend()).status).toBe(429);
      await passCooldown();
      expect((await resend()).status).toBe(200);
      const second = lastCode();
      if (first !== second) expect((await secondStep(challengeToken, first)).status).toBe(400);
      expect((await secondStep(challengeToken, second)).status).toBe(200);
    });

    it('refuses a user blocked between the two steps', async () => {
      await createUser({ twoFactorEnabled: true });
      const challengeToken = (await login()).body.data.challengeToken as string;
      await prisma.user.update({ where: { email: EMAIL }, data: { status: 'BLOCKED' } });
      const res = await secondStep(challengeToken, lastCode());
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('USER_BLOCKED');
    });
  });

  describe('POST /auth/forgot-password and /auth/reset-password', () => {
    const forgot = (email = EMAIL) =>
      request(app).post('/api/v1/auth/forgot-password').send({ email });
    const reset = (code: string, newPassword = 'brand-new-pass') =>
      request(app)
        .post('/api/v1/auth/reset-password')
        .set(MOBILE)
        .send({ email: EMAIL, code, newPassword });

    it('resets the password with the emailed code and ends every other session', async () => {
      const user = await createUser({ mustChangePassword: true });
      await prisma.user.update({
        where: { id: user.id },
        data: { lockedUntil: new Date(Date.now() + 60_000) },
      });
      const oldSession = await prisma.refreshToken.create({
        data: {
          userId: user.id,
          familyId: user.id,
          tokenHash: 'old-session-hash',
          expiresAt: new Date(Date.now() + 60_000),
        },
      });

      expect((await forgot()).status).toBe(200);
      expect(sent[0]?.to).toBe(EMAIL);
      const res = await reset(lastCode());

      expect(res.status).toBe(200);
      expect(res.body.data.refreshToken).toEqual(expect.any(String));
      expect(res.body.data.user.mustChangePassword).toBe(false);
      const revoked = await prisma.refreshToken.findUniqueOrThrow({ where: { id: oldSession.id } });
      expect(revoked.revokedAt).not.toBeNull();
      const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(stored.lockedUntil).toBeNull();

      expect((await login()).status).toBe(401);
      expect((await login('brand-new-pass')).status).toBe(200);
      const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: user.id } });
      expect(audit).toMatchObject({ actorId: user.id, action: 'USER_PASSWORD_RESET_BY_EMAIL' });
    });

    it('gives the same answer for an unknown email and sends nothing', async () => {
      await createUser();
      const unknown = await forgot('nobody@example.com');
      expect(unknown.status).toBe(200);
      expect(unknown.body.data).toEqual({
        email: 'nobody@example.com',
        expiresAt: expect.any(String),
        resendAvailableAt: expect.any(String),
      });
      expect(sent).toHaveLength(0);
    });

    it('refuses a wrong code and a code made for signup', async () => {
      await createUser({ verified: false });
      await request(app).post('/api/v1/auth/resend-otp').send({ email: EMAIL, purpose: 'SIGNUP' });
      const signupCode = lastCode();
      expect((await reset(signupCode)).status).toBe(400);

      await forgot();
      const code = lastCode();
      expect((await reset(code === '000000' ? '111111' : '000000')).body.error.code).toBe(
        'OTP_INVALID',
      );
      // The reset code also proves the email.
      expect((await reset(code)).status).toBe(200);
      const stored = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
      expect(stored.emailVerifiedAt).not.toBeNull();
    });

    it('returns 400 for a short new password', async () => {
      await createUser();
      await forgot();
      const res = await reset(lastCode(), '123');
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].path).toBe('body.newPassword');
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
        (await agent.post('/api/v1/auth/login').send({ email: EMAIL, password: PASSWORD })).status,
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
      const admin = await createUser({
        phone: '+8801700000002',
        email: 'admin@example.com',
        role: 'ADMIN',
      });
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
