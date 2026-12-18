import { randomBytes } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import { SMS_SETTINGS_KEY } from '../../contracts/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { createSecretBox } from '../../lib/secret-box.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

// Made-up test values (AGENTS.md hard rule 3).
const API_KEY = 'TestKey000000000Abcd';
const SENDER_ID = '8809600000000';
const NEW_PHONE = '+8801700009001';
const settingsBody = (extra: Record<string, unknown> = {}) => ({
  provider: 'BULKSMSBD',
  senderId: SENDER_ID,
  apiKey: API_KEY,
  costPerSms: 35,
  lowBalance: 5_000,
  ...extra,
});
const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe.skipIf(!testDatabaseUrl)('admin SMS page (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let admin: { id: string; auth: string };
  let customer: { id: string; auth: string };
  let smsCode: number;
  let counter = 0;
  const fetchImpl = vi.fn<typeof fetch>(async (url) =>
    String(url).includes('getBalanceApi')
      ? reply({ response_code: 202, balance: 40 })
      : reply({ response_code: smsCode }),
  );
  const sentBodies = () =>
    fetchImpl.mock.calls
      .filter(([url]) => String(url).endsWith('/smsapi'))
      .map(([, init]) => Object.fromEntries(new URLSearchParams(String(init?.body))));

  async function createUser(role: 'CUSTOMER' | 'ADMIN') {
    counter += 1;
    const phone = `+8801700008${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `এসএমএস ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  const saveSettings = (extra: Record<string, unknown> = {}) =>
    request(app)
      .put('/api/v1/admin/sms/settings')
      .set('Authorization', admin.auth)
      .send(settingsBody(extra));

  beforeAll(() => {
    prisma = createTestPrisma();
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      secrets: createSecretBox(randomBytes(32)),
      smsFetch: fetchImpl,
    });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    fetchImpl.mockClear();
    smsCode = 202;
    admin = await createUser('ADMIN');
    customer = await createUser('CUSTOMER');
  });

  it('is for admins only', async () => {
    expect((await request(app).get('/api/v1/admin/sms/settings')).status).toBe(401);
    const res = await request(app)
      .get('/api/v1/admin/sms/summary')
      .set('Authorization', customer.auth);
    expect(res.status).toBe(403);
  });

  it('starts from the env (off here) and can store a key', async () => {
    const res = await request(app)
      .get('/api/v1/admin/sms/settings')
      .set('Authorization', admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      provider: 'NONE',
      senderId: null,
      apiKeySet: false,
      apiKeyHint: null,
      costPerSms: 35,
      lowBalance: 5_000,
      source: 'ENV',
      canStoreKey: true,
    });
  });

  it('needs a key and a sender ID for BulkSMSBD', async () => {
    const res = await saveSettings({ apiKey: undefined });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ path: 'body.apiKey', message: 'API key দিন' }]);
    expect((await saveSettings({ apiKey: 'short' })).status).toBe(400);
  });

  it('seals the key, never returns or audits it, and sends OTPs through it', async () => {
    const saved = await saveSettings();
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({
      provider: 'BULKSMSBD',
      senderId: SENDER_ID,
      apiKeySet: true,
      apiKeyHint: 'Abcd',
      source: 'ADMIN',
    });
    expect(JSON.stringify(saved.body)).not.toContain(API_KEY);
    const row = await prisma.appSetting.findUniqueOrThrow({ where: { key: SMS_SETTINGS_KEY } });
    expect(JSON.stringify(row.value)).not.toContain(API_KEY);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'SETTING_UPDATED', entityId: SMS_SETTINGS_KEY },
    });
    expect(JSON.stringify(audit)).not.toContain(API_KEY);

    const otp = await request(app)
      .post('/api/v1/auth/otp')
      .send({ phone: NEW_PHONE, purpose: 'REGISTER' });
    expect(otp.status).toBe(200);
    expect(otp.body.data.sent).toBe(true);
    const [sms] = sentBodies();
    expect(sms).toMatchObject({ api_key: API_KEY, senderid: SENDER_ID, number: '8801700009001' });

    const code = sms?.message?.match(/\d{6}/)?.[0];
    const register = await request(app)
      .post('/api/v1/auth/register')
      .set('X-Client', 'mobile')
      .send({ phone: NEW_PHONE, name: 'Test User', password: 'correct-horse-1', otp: code });
    expect(register.status).toBe(201);
    const log = await prisma.smsLog.findFirstOrThrow({ where: { phone: NEW_PHONE } });
    expect(log).toMatchObject({ purpose: 'OTP_REGISTER', status: 'SENT', cost: 35 });
    expect(log.verifiedAt).not.toBeNull();
  });

  it('keeps the stored key when it is left out, and NONE turns SMS off', async () => {
    await saveSettings();
    const off = await saveSettings({ provider: 'NONE', apiKey: undefined });
    expect(off.body.data).toMatchObject({ provider: 'NONE', apiKeySet: true, apiKeyHint: 'Abcd' });
    const otp = await request(app)
      .post('/api/v1/auth/otp')
      .send({ phone: NEW_PHONE, purpose: 'REGISTER' });
    expect(otp.body.data).toEqual({ sent: false });
    expect((await saveSettings({ apiKey: undefined })).status).toBe(200);
  });

  it('keeps the cost and low balance when they are left out', async () => {
    await saveSettings({ costPerSms: 50, lowBalance: 9_000 });
    const res = await saveSettings({ costPerSms: undefined, lowBalance: undefined });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ costPerSms: 50, lowBalance: 9_000 });
  });

  it('shows the stored key to an admin only, no-store, audited without the key', async () => {
    const path = '/api/v1/admin/sms/settings/api-key';
    expect((await request(app).get(path)).status).toBe(401);
    expect((await request(app).get(path).set('Authorization', customer.auth)).status).toBe(403);
    const none = await request(app).get(path).set('Authorization', admin.auth);
    expect(none.body.data).toEqual({ apiKey: null });

    await saveSettings();
    const res = await request(app).get(path).set('Authorization', admin.auth);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toEqual({ apiKey: API_KEY });
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'SMS_KEY_VIEWED' } });
    expect(audit.actorId).toBe(admin.id);
    expect(JSON.stringify(audit)).not.toContain(API_KEY);
  });

  it('checks a typed or the stored key against the gateway', async () => {
    const path = '/api/v1/admin/sms/settings/check';
    expect((await request(app).post(path).send({})).status).toBe(401);
    const none = await request(app).post(path).set('Authorization', admin.auth).send({});
    expect(none.status).toBe(409);
    expect(
      (await request(app).post(path).set('Authorization', admin.auth).send({ apiKey: 'x' })).status,
    ).toBe(400);

    const typed = await request(app)
      .post(path)
      .set('Authorization', admin.auth)
      .send({ apiKey: API_KEY });
    expect(typed.status).toBe(200);
    expect(typed.body.data).toEqual({ ok: true, balance: 4_000, providerCode: 202 });
    expect(await prisma.appSetting.count({ where: { key: SMS_SETTINGS_KEY } })).toBe(0);

    await saveSettings();
    fetchImpl.mockResolvedValueOnce(reply({ response_code: 1003 }));
    const refused = await request(app).post(path).set('Authorization', admin.auth).send({});
    expect(refused.body.data).toEqual({ ok: false, balance: null, providerCode: 1003 });
  });

  it('sends a test SMS, logs and audits it; a refused one is logged with the code', async () => {
    const off = await request(app)
      .post('/api/v1/admin/sms/test')
      .set('Authorization', admin.auth)
      .send({ phone: '01700009002' });
    expect(off.status).toBe(409);
    expect(off.body.error.code).toBe('SMS_NOT_CONFIGURED');

    await saveSettings();
    const sent = await request(app)
      .post('/api/v1/admin/sms/test')
      .set('Authorization', admin.auth)
      .send({ phone: '01700009002' });
    expect(sent.status).toBe(201);
    expect(sent.body.data).toMatchObject({
      phone: '+8801700009002',
      purpose: 'TEST',
      status: 'SENT',
      sentBy: { id: admin.id },
    });
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'SMS_TEST_SENT' } });
    expect(audit.after).toEqual({ phone: '+880170****002' });

    smsCode = 1032;
    const refused = await request(app)
      .post('/api/v1/admin/sms/test')
      .set('Authorization', admin.auth)
      .send({ phone: '01700009002' });
    expect(refused.status).toBe(502);
    const failed = await prisma.smsLog.findFirstOrThrow({ where: { status: 'FAILED' } });
    expect(failed).toMatchObject({ providerCode: 1032, cost: 0 });
  });

  it('lists logs newest first with filters and a cursor', async () => {
    await saveSettings();
    for (const phone of ['01700009003', '01700009004']) {
      await request(app)
        .post('/api/v1/admin/sms/test')
        .set('Authorization', admin.auth)
        .send({ phone });
    }
    const first = await request(app)
      .get('/api/v1/admin/sms/logs?limit=1&purpose=TEST')
      .set('Authorization', admin.auth);
    expect(first.status).toBe(200);
    expect(first.body.data.map((log: { phone: string }) => log.phone)).toEqual(['+8801700009004']);
    const next = await request(app)
      .get(`/api/v1/admin/sms/logs?limit=1&cursor=${first.body.meta.nextCursor}`)
      .set('Authorization', admin.auth);
    expect(next.body.data.map((log: { phone: string }) => log.phone)).toEqual(['+8801700009003']);
    const byPhone = await request(app)
      .get('/api/v1/admin/sms/logs?phone=01700009003')
      .set('Authorization', admin.auth);
    expect(byPhone.body.data).toHaveLength(1);
  });

  it('sums the periods and reads the balance from the gateway', async () => {
    await saveSettings();
    await request(app)
      .post('/api/v1/admin/sms/test')
      .set('Authorization', admin.auth)
      .send({ phone: '01700009005' });
    const res = await request(app)
      .get('/api/v1/admin/sms/summary')
      .set('Authorization', admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      enabled: true,
      provider: 'BULKSMSBD',
      balance: 4_000,
      balanceError: false,
      lowBalance: true,
      today: { sent: 1, failed: 0, verified: 0, cost: 35 },
      last30Days: { sent: 1 },
    });
  });
});
