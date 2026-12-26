import type { PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

// Made-up test values (AGENTS.md hard rule 3).
const DEVICE = 'test-device-0001';
const SUPPORT = '+8801700007000';
const phoneN = (n: number) => `+88017000071${String(n).padStart(2, '0')}`;

describe.skipIf(!testDatabaseUrl)('sign-up guard and support contact (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let texts: string[];
  let admin: { id: string; auth: string };
  let customer: { auth: string };
  let counter = 0;

  async function createUser(role: 'CUSTOMER' | 'ADMIN', signupDeviceId?: string) {
    counter += 1;
    const user = await prisma.user.create({
      data: { phone: `+8801700008${String(500 + counter)}`, role, signupDeviceId },
    });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  const askOtp = (phone: string, device: string | null = DEVICE) => {
    const req = request(app).post('/api/v1/auth/otp');
    if (device) req.set('X-Device-Id', device);
    return req.send({ phone, purpose: 'REGISTER' });
  };

  const saveSettings = (body: Record<string, unknown>) =>
    request(app)
      .put('/api/v1/admin/settings/access')
      .set('Authorization', admin.auth)
      .send({
        supportPhone: SUPPORT,
        maxAccountsPerDevice: 2,
        maxOtpPerDevicePerDay: 5,
        maxOtpPerIpPerDay: 10,
        ...body,
      });

  beforeAll(() => {
    prisma = createTestPrisma();
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      sms: { send: async (_to, text) => void texts.push(text) },
    });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    texts = [];
    admin = await createUser('ADMIN');
    customer = await createUser('CUSTOMER');
  });

  it('shows the support number to anyone once an admin sets it', async () => {
    const none = { phone: null, whatsapp: null, email: null, address: null, hours: null };
    expect((await request(app).get('/api/v1/support-contact')).body.data).toEqual(none);
    expect((await saveSettings({})).status).toBe(200);
    const res = await request(app).get('/api/v1/support-contact');
    expect(res.body.data).toEqual({ ...none, phone: SUPPORT });
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: 'access' } });
    expect(audit.action).toBe('SETTING_UPDATED');
  });

  it('shows the contact details an admin saves, the contact phone first', async () => {
    await saveSettings({});
    const contact = {
      phone: '01700007001',
      whatsapp: '+8801700007002',
      email: 'support@example.com',
      address: 'Test office, Test road',
      hours: 'Every day, 9 am to 9 pm',
    };
    const saved = await request(app)
      .put('/api/v1/admin/settings/contact')
      .set('Authorization', admin.auth)
      .send(contact);
    expect(saved.status).toBe(200);
    expect(saved.body.data.phone).toBe('+8801700007001');
    const res = await request(app).get('/api/v1/support-contact');
    expect(res.body.data).toEqual({ ...contact, phone: '+8801700007001' });
    const admins = await request(app)
      .get('/api/v1/admin/settings/contact')
      .set('Authorization', admin.auth);
    expect(admins.body.data.email).toBe('support@example.com');
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: 'contact' } });
    expect(audit.action).toBe('SETTING_UPDATED');
  });

  it('refuses a bad contact email, and keeps contact settings for admins only', async () => {
    const body = { phone: null, whatsapp: null, email: 'not-an-email', address: null, hours: null };
    const put = (auth?: string) => {
      const req = request(app).put('/api/v1/admin/settings/contact');
      if (auth) req.set('Authorization', auth);
      return req.send(body);
    };
    expect((await put(admin.auth)).status).toBe(400);
    expect((await put()).status).toBe(401);
    expect((await put(customer.auth)).status).toBe(403);
  });

  it('keeps the settings and blocks for admins only', async () => {
    expect((await request(app).get('/api/v1/admin/settings/access')).status).toBe(401);
    for (const path of ['/api/v1/admin/settings/access', '/api/v1/admin/access-blocks']) {
      expect((await request(app).get(path).set('Authorization', customer.auth)).status).toBe(403);
    }
    const bad = await saveSettings({ maxAccountsPerDevice: 0 });
    expect(bad.status).toBe(400);
  });

  it('blocks a device that already opened the allowed accounts, until an admin lifts it', async () => {
    await createUser('CUSTOMER', DEVICE);
    await createUser('CUSTOMER', DEVICE);
    const res = await askOtp(phoneN(1));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCESS_BLOCKED');
    expect(texts).toHaveLength(0);

    const block = await prisma.accessBlock.findFirstOrThrow({ where: { kind: 'DEVICE' } });
    expect(block).toMatchObject({ value: DEVICE, reason: 'TOO_MANY_ACCOUNTS', expiresAt: null });

    expect((await askOtp(phoneN(2))).status).toBe(403);
    expect((await prisma.accessBlock.findUniqueOrThrow({ where: { id: block.id } })).hits).toBe(2);

    const removed = await request(app)
      .delete(`/api/v1/admin/access-blocks/${block.id}`)
      .set('Authorization', admin.auth);
    expect(removed.status).toBe(204);
    // Still two accounts on it: the next sign-up blocks it again.
    expect((await askOtp(phoneN(3))).status).toBe(403);
  });

  it('blocks an IP for a day after too many sign-up codes', async () => {
    await saveSettings({ maxOtpPerIpPerDay: 2 });
    expect((await askOtp(phoneN(1), null)).status).toBe(200);
    expect((await askOtp(phoneN(2), null)).status).toBe(200);
    const third = await askOtp(phoneN(3), null);
    expect(third.status).toBe(403);
    const block = await prisma.accessBlock.findFirstOrThrow({ where: { kind: 'IP' } });
    expect(block.reason).toBe('TOO_MANY_OTP_IP');
    expect(block.expiresAt?.getTime()).toBeGreaterThan(Date.now() + 23 * 60 * 60_000);
  });

  it('blocks a device asking codes for many phones', async () => {
    await saveSettings({ maxOtpPerDevicePerDay: 1 });
    expect((await askOtp(phoneN(1))).status).toBe(200);
    expect((await askOtp(phoneN(2))).status).toBe(403);
    const block = await prisma.accessBlock.findFirstOrThrow({ where: { kind: 'DEVICE' } });
    expect(block.reason).toBe('TOO_MANY_OTP_DEVICE');
  });

  it('lets an ALLOW-ed device past the limits, and a manual block keeps a phone out', async () => {
    await createUser('CUSTOMER', DEVICE);
    await createUser('CUSTOMER', DEVICE);
    const allow = await request(app)
      .post('/api/v1/admin/access-blocks')
      .set('Authorization', admin.auth)
      .send({ kind: 'DEVICE', value: DEVICE, effect: 'ALLOW', note: 'অফিসের ফোন' });
    expect(allow.status).toBe(201);
    expect(allow.body.data).toMatchObject({ effect: 'ALLOW', reason: 'MANUAL', active: true });
    expect((await askOtp(phoneN(1))).status).toBe(200);

    const block = await request(app)
      .post('/api/v1/admin/access-blocks')
      .set('Authorization', admin.auth)
      .send({ kind: 'PHONE', value: phoneN(2), effect: 'BLOCK', hours: 2 });
    expect(block.status).toBe(201);
    expect((await askOtp(phoneN(2), null)).status).toBe(403);

    const list = await request(app)
      .get('/api/v1/admin/access-blocks?kind=PHONE')
      .set('Authorization', admin.auth);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ value: phoneN(2), hits: 1 });
    const actions = await prisma.auditLog.findMany({ where: { entity: 'AccessBlock' } });
    expect(actions.map((row) => row.action)).toEqual([
      'ACCESS_BLOCK_CREATED',
      'ACCESS_BLOCK_CREATED',
    ]);
  });

  it('reads the user IP through the trusted web server only', async () => {
    const viaWeb = (target: Express) =>
      request(target)
        .post('/api/v1/auth/otp')
        .set('X-Forwarded-For', '203.0.113.5, 198.51.100.9')
        .send({ phone: phoneN(1), purpose: 'REGISTER' });
    await viaWeb(app);
    expect((await prisma.otpCode.findFirstOrThrow()).ip).toBe('198.51.100.9');

    await prisma.otpCode.deleteMany();
    const trusting = createApp({
      env: { ...testEnv, TRUSTED_PROXY_IPS: ['198.51.100.9'] },
      logger: testLogger,
      prisma,
      sms: { send: async () => undefined },
    });
    await viaWeb(trusting);
    expect((await prisma.otpCode.findFirstOrThrow()).ip).toBe('203.0.113.5');
  });

  it('refuses a bad block value', async () => {
    const res = await request(app)
      .post('/api/v1/admin/access-blocks')
      .set('Authorization', admin.auth)
      .send({ kind: 'IP', value: 'not-an-ip', effect: 'BLOCK' });
    expect(res.status).toBe(400);
  });

  it('records the device on sign-up and refuses one past the limit', async () => {
    await saveSettings({ maxAccountsPerDevice: 1 });
    const register = (phone: string, otp = '000000') =>
      request(app)
        .post('/api/v1/auth/register')
        .set('X-Device-Id', DEVICE)
        .set('X-Client', 'mobile')
        .send({ phone, name: 'Test User', password: 'correct-horse-1', otp });
    // SMS is on in this app, so take the code from the text.
    await askOtp(phoneN(1));
    const first = await register(phoneN(1), texts.at(-1)?.match(/\d{6}/)?.[0]);
    expect(first.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({ where: { phone: phoneN(1) } });
    expect(user.signupDeviceId).toBe(DEVICE);
    expect((await register(phoneN(2))).status).toBe(403);
  });

  describe('POST /admin/users', () => {
    const create = (auth: string, body: Record<string, unknown>) =>
      request(app).post('/api/v1/admin/users').set('Authorization', auth).send(body);

    it('opens as many customer accounts as needed, with a one-time password', async () => {
      for (const n of [1, 2]) {
        const res = await create(admin.auth, { phone: phoneN(n), name: `গ্রাহক ${n}` });
        expect(res.status).toBe(201);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.body.data.customer).toMatchObject({ phone: phoneN(n), bookingCount: 0 });
        expect(res.body.data.temporaryPassword).toMatch(/^[A-Za-z0-9]{10}$/);
      }
      const user = await prisma.user.findUniqueOrThrow({ where: { phone: phoneN(1) } });
      expect(user).toMatchObject({ role: 'CUSTOMER', mustChangePassword: true });
      expect(user.passwordHash).not.toBeNull();
      const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: user.id } });
      expect(audit.action).toBe('USER_CREATED');
      expect(JSON.stringify(audit.after)).not.toContain('password');
    });

    it('returns 409 for a taken phone, 400 for a bad one and 403 for a customer', async () => {
      await create(admin.auth, { phone: phoneN(1), name: 'গ্রাহক' });
      expect((await create(admin.auth, { phone: phoneN(1), name: 'আবার' })).status).toBe(409);
      expect((await create(admin.auth, { phone: '123', name: 'ভুল' })).status).toBe(400);
      expect((await create(customer.auth, { phone: phoneN(2), name: 'না' })).status).toBe(403);
    });
  });
});
