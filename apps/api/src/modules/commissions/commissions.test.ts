import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import { COMMISSION_SETTING_KEYS, DEFAULT_COMMISSION_SETTINGS } from '../../contracts/index.ts';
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

const TAG = randomUUID().slice(0, 8);
const DAY_MS = 24 * 60 * 60 * 1000;
const SETTING_KEYS = Object.values(COMMISSION_SETTING_KEYS);

describe.skipIf(!testDatabaseUrl)('commissions (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  let settingsBefore: { key: string; value: unknown }[];
  type Account = { id: string; auth: string };
  let admin: Account;
  let customer: Account;
  let workerA: Account & { workerId: string };
  let workerB: Account & { workerId: string };
  // c1 DUE 40 days old, c2 PAID, c3 WAIVED, c4 DUE in a PENDING settlement (all A); c5 DUE (B).
  const c = { c1: '', c2: '', c3: '', c4: '', c5: '' };
  let counter = 0;

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700000${String(800 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `ব্যবহারকারী ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createWorker() {
    const account = await createUser('WORKER');
    const worker = await prisma.worker.create({
      data: {
        userId: account.id,
        nidNumberEnc: 'v1.not.a.real',
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${account.id}/${randomUUID()}`,
        nidBackKey: `nid/${account.id}/${randomUUID()}`,
        status: 'APPROVED',
      },
    });
    return { ...account, workerId: worker.id };
  }

  async function commission(
    workerId: string,
    amount: number,
    status: 'DUE' | 'PAID' | 'WAIVED',
    extra: { createdAt?: Date; settlementId?: string } = {},
  ) {
    counter += 1;
    const booking = await prisma.booking.create({
      data: {
        bookingNo: `B${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: customer.id,
        workerId,
        skillId,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: new Date(),
        status: 'CONFIRMED',
        finalAmount: amount * 10,
        confirmedAt: extra.createdAt ?? new Date(),
      },
    });
    const row = await prisma.commission.create({
      data: {
        bookingId: booking.id,
        workerId,
        rateBps: 1000,
        baseAmount: amount * 10,
        amount,
        status,
        ...extra,
      },
    });
    return row.id;
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    settingsBefore = await prisma.appSetting.findMany({ where: { key: { in: SETTING_KEYS } } });
    skillId = (
      await prisma.skill.create({ data: { slug: `t-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `ই ${TAG}`, type: 'UNION' } })).id;
    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    // Put the shared test database's settings back as we found them.
    await prisma.appSetting.deleteMany({ where: { key: { in: SETTING_KEYS } } });
    for (const { key, value } of settingsBefore) {
      await prisma.appSetting.create({ data: { key, value: value as number } });
    }
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    for (const [field, key] of Object.entries(COMMISSION_SETTING_KEYS)) {
      const value = DEFAULT_COMMISSION_SETTINGS[field as keyof typeof COMMISSION_SETTING_KEYS];
      await prisma.appSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
    }
    admin = await createUser('ADMIN');
    customer = await createUser('CUSTOMER');
    workerA = await createWorker();
    workerB = await createWorker();

    c.c1 = await commission(workerA.workerId, 6_000, 'DUE', {
      createdAt: new Date(Date.now() - 40 * DAY_MS),
    });
    c.c2 = await commission(workerA.workerId, 1_000, 'PAID', {
      createdAt: new Date(Date.now() - 30 * DAY_MS),
    });
    c.c3 = await commission(workerA.workerId, 500, 'WAIVED', {
      createdAt: new Date(Date.now() - 20 * DAY_MS),
    });
    const settlement = await prisma.commissionSettlement.create({
      data: { workerId: workerA.workerId, amount: 1_000, method: 'BKASH', trxId: `T${TAG}` },
    });
    c.c4 = await commission(workerA.workerId, 1_000, 'DUE', {
      createdAt: new Date(Date.now() - 10 * DAY_MS),
      settlementId: settlement.id,
    });
    c.c5 = await commission(workerB.workerId, 100, 'DUE');
  });

  const get = (auth: string, path: string, query: Record<string, string | number> = {}) =>
    request(app).get(`/api/v1${path}`).query(query).set('Authorization', auth);
  const ids = (res: request.Response) => res.body.data.map((row: { id: string }) => row.id);

  describe('GET /commissions', () => {
    it("lists the worker's own commissions with all their dues", async () => {
      const res = await get(workerA.auth, '/commissions');
      expect(res.status).toBe(200);
      expect(ids(res)).toEqual([c.c4, c.c3, c.c2, c.c1]);
      expect(res.body.data[0]).toMatchObject({
        amount: 1_000,
        status: 'DUE',
        settlementStatus: 'PENDING',
        skill: { id: skillId },
      });
      expect(res.body.meta).toMatchObject({
        nextCursor: null,
        dueTotal: 7_000,
        dueCount: 2,
        overdue: true,
      });

      // Totals cover all dues even when the page is filtered and short.
      const paid = await get(workerA.auth, '/commissions', { status: 'PAID', limit: 1 });
      expect(ids(paid)).toEqual([c.c2]);
      expect(paid.body.meta.dueTotal).toBe(7_000);

      const b = await get(workerB.auth, '/commissions');
      expect(b.body.meta).toMatchObject({ dueTotal: 100, overdue: false });
    });

    it('pages with a cursor and returns 403 to a customer', async () => {
      const first = await get(workerA.auth, '/commissions', { limit: 2 });
      const second = await get(workerA.auth, '/commissions', {
        limit: 2,
        cursor: first.body.meta.nextCursor,
      });
      expect([...ids(first), ...ids(second)]).toEqual([c.c4, c.c3, c.c2, c.c1]);
      expect((await get(customer.auth, '/commissions')).status).toBe(403);
    });
  });

  describe('GET /admin/commissions', () => {
    it('lists every commission with totals over the whole filter', async () => {
      const res = await get(admin.auth, '/admin/commissions');
      expect(res.status).toBe(200);
      expect(ids(res)).toHaveLength(5);
      expect(res.body.meta).toEqual({
        nextCursor: null,
        dueTotal: 7_100,
        paidTotal: 1_000,
        waivedTotal: 500,
      });
      expect(res.body.data[0].worker.phone).toMatch(/^\+880/);

      const b = await get(admin.auth, '/admin/commissions', { workerId: workerB.workerId });
      expect(ids(b)).toEqual([c.c5]);
      const overdue = await get(admin.auth, '/admin/commissions', { overdueOnly: 'true' });
      expect(ids(overdue)).toEqual([c.c4, c.c1]);
      expect(overdue.body.meta).toMatchObject({ dueTotal: 7_000, paidTotal: 0 });
    });

    it('returns 403 to a worker', async () => {
      expect((await get(workerA.auth, '/admin/commissions')).status).toBe(403);
    });
  });

  describe('POST /admin/commissions/:id/waive', () => {
    const waive = (id: string, body: object) =>
      request(app)
        .post(`/api/v1/admin/commissions/${id}/waive`)
        .set('Authorization', admin.auth)
        .send(body);

    it('waives a DUE commission once, with an audit log', async () => {
      const res = await waive(c.c1, { reason: 'প্রথম মাসের ছাড়' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: c.c1, status: 'WAIVED' });
      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'COMMISSION_WAIVED' },
      });
      expect(log).toMatchObject({ actorId: admin.id, entityId: c.c1 });
      expect(log.after).toMatchObject({ status: 'WAIVED', reason: 'প্রথম মাসের ছাড়' });

      const again = await waive(c.c1, { reason: 'আবার' });
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('COMMISSION_NOT_DUE');
    });

    it('refuses one waiting in a pending settlement, no reason and an unknown id', async () => {
      expect((await waive(c.c4, { reason: 'না' })).status).toBe(409);
      expect((await waive(c.c5, {})).status).toBe(400);
      expect((await waive(randomUUID(), { reason: 'না' })).status).toBe(404);
    });
  });

  describe('/admin/settings/commission', () => {
    it('reads and changes only the sent settings, audit logged', async () => {
      const read = await get(admin.auth, '/admin/settings/commission');
      expect(read.body.data).toEqual(DEFAULT_COMMISSION_SETTINGS);

      const res = await request(app)
        .patch('/api/v1/admin/settings/commission')
        .set('Authorization', admin.auth)
        .send({ dueMaxDays: 60 });
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ ...DEFAULT_COMMISSION_SETTINGS, dueMaxDays: 60 });
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'SETTING_UPDATED' } });
      expect(log.before).toEqual({ dueMaxDays: DEFAULT_COMMISSION_SETTINGS.dueMaxDays });
      expect(log.after).toEqual({ dueMaxDays: 60 });

      // 40 days is no longer overdue.
      const mine = await get(workerA.auth, '/commissions');
      expect(mine.body.meta.overdue).toBe(false);
    });

    it('refuses an empty change, a rate above 50% and a worker', async () => {
      const patch = (auth: string, body: object) =>
        request(app)
          .patch('/api/v1/admin/settings/commission')
          .set('Authorization', auth)
          .send(body);
      expect((await patch(admin.auth, {})).status).toBe(400);
      expect((await patch(admin.auth, { defaultRateBps: 6_000 })).status).toBe(400);
      expect((await patch(workerA.auth, { dueMaxDays: 10 })).status).toBe(403);
    });
  });
});
