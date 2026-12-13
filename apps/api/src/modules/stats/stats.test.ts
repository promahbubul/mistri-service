import { randomBytes, randomUUID } from 'node:crypto';

import type { Prisma, PrismaClient } from '../../db/index.ts';
import { REDACTED, dhakaDateOf, dhakaMonthKey } from '../../contracts/index.ts';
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

describe.skipIf(!testDatabaseUrl)('admin stats and audit logs (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let plumbing: number;
  let wiring: number;
  let areaId: number;
  type Account = { id: string; auth: string };
  let alice: Account;
  let admin: Account;
  let workerId: string;
  let counter = 0;

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN', name: string) {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700002${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createBooking(extra: Partial<Prisma.BookingUncheckedCreateInput> = {}) {
    counter += 1;
    return prisma.booking.create({
      data: {
        bookingNo: `S${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: alice.id,
        skillId: plumbing,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: new Date(Date.now() + DAY_MS),
        ...extra,
      },
    });
  }

  const get = (path: string, auth = admin.auth) =>
    request(app).get(`/api/v1${path}`).set('Authorization', auth);

  beforeAll(async () => {
    prisma = createTestPrisma();
    plumbing = (
      await prisma.skill.create({ data: { slug: `sp-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    wiring = (
      await prisma.skill.create({
        data: { slug: `sw-${TAG}`, nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'E' },
      })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `এস ${TAG}`, type: 'UNION' } })).id;
    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.deleteMany({ where: { id: { in: [plumbing, wiring] } } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    alice = await createUser('CUSTOMER', 'আলিয়া বেগম');
    admin = await createUser('ADMIN', 'অ্যাডমিন');
    const workerUser = await createUser('WORKER', 'করিম উদ্দিন');
    workerId = (
      await prisma.worker.create({
        data: {
          userId: workerUser.id,
          nidNumberEnc: 'v1.not.a.real',
          nidNumberHash: randomBytes(32).toString('hex'),
          nidFrontKey: `nid/${workerUser.id}/${randomUUID()}`,
          nidBackKey: `nid/${workerUser.id}/${randomUUID()}`,
          status: 'PENDING_VERIFICATION',
        },
      })
    ).id;
  });

  describe('GET /admin/stats', () => {
    it('counts the cards and fills every chart bucket', async () => {
      const yesterday = new Date(Date.now() - DAY_MS);
      await createBooking();
      await createBooking({ status: 'ASSIGNED', workerId });
      await createBooking({ skillId: wiring, createdAt: yesterday });
      const done = await createBooking({ status: 'CONFIRMED', workerId, finalAmount: 100_000 });
      await prisma.commission.create({
        data: { bookingId: done.id, workerId, rateBps: 1000, baseAmount: 100_000, amount: 10_000 },
      });
      await prisma.commissionSettlement.create({
        data: {
          workerId,
          amount: 5_000,
          method: 'BKASH',
          trxId: `v${TAG}`,
          senderAccount: '01700000999',
          status: 'VERIFIED',
          verifiedAt: new Date(),
        },
      });
      await prisma.commissionSettlement.create({
        data: {
          workerId,
          amount: 2_000,
          method: 'NAGAD',
          trxId: `p${TAG}`,
          senderAccount: '01700000999',
        },
      });
      await prisma.complaint.create({
        data: { raisedById: alice.id, description: 'দেরি করে এসেছেন, কাজ অর্ধেক' },
      });

      const response = await get('/admin/stats');
      expect(response.status).toBe(200);
      const { cards, charts } = response.body.data;
      expect(cards).toEqual({
        todayBookings: 3,
        pendingBookings: 2,
        activeBookings: 1,
        pendingWorkerApplications: 1,
        commissionDueTotal: 10_000,
        commissionCollectedThisMonth: 5_000,
        pendingSettlements: 1,
        openComplaints: 1,
      });

      expect(charts.bookingsPerDay).toHaveLength(30);
      expect(charts.bookingsPerDay.at(-1)).toEqual({ date: dhakaDateOf(new Date()), count: 3 });
      expect(charts.bookingsPerDay.at(-2)).toEqual({ date: dhakaDateOf(yesterday), count: 1 });
      expect(charts.commissionPerMonth).toHaveLength(6);
      expect(charts.commissionPerMonth.at(-1)).toEqual({
        month: dhakaMonthKey(new Date()),
        amount: 10_000,
      });
      expect(charts.bookingsBySkill).toEqual([
        { skill: expect.objectContaining({ id: plumbing, nameBn: 'প্লাম্বার' }), count: 3 },
        { skill: expect.objectContaining({ id: wiring }), count: 1 },
      ]);
      expect(response.body.data.shop).toEqual({
        pendingOrders: 0,
        activeOrders: 0,
        pendingPayments: 0,
        salesThisMonth: 0,
        lowStockProducts: expect.any(Number),
      });
    });

    it('is for admins only', async () => {
      expect((await get('/admin/stats', alice.auth)).status).toBe(403);
      expect((await request(app).get('/api/v1/admin/stats')).status).toBe(401);
    });
  });

  describe('GET /admin/audit-logs', () => {
    async function addLog(extra: Partial<Prisma.AuditLogUncheckedCreateInput> = {}) {
      return prisma.auditLog.create({
        data: {
          actorId: admin.id,
          action: 'WORKER_APPROVE',
          entity: 'Worker',
          entityId: workerId,
          before: { status: 'PENDING_VERIFICATION' },
          after: { status: 'APPROVED' },
          ...extra,
        },
      });
    }

    it('lists newest first with the actor, redacts secrets, and pages', async () => {
      const base = Date.now();
      await addLog({ createdAt: new Date(base - 2000) });
      await addLog({
        action: 'USER_PASSWORD_RESET',
        entity: 'User',
        entityId: alice.id,
        before: { passwordHash: 'should-not-show', nested: { refreshToken: 'x' } },
        after: { nidNumber: '1234567890', mustChangePassword: true },
        createdAt: new Date(base - 1000),
      });

      const first = await get('/admin/audit-logs?limit=1');
      expect(first.status).toBe(200);
      expect(first.body.data).toHaveLength(1);
      expect(first.body.data[0]).toMatchObject({
        action: 'USER_PASSWORD_RESET',
        actor: { id: admin.id, name: 'অ্যাডমিন', role: 'ADMIN' },
        before: { passwordHash: REDACTED, nested: { refreshToken: REDACTED } },
        after: { nidNumber: REDACTED, mustChangePassword: true },
      });

      const second = await get(`/admin/audit-logs?limit=1&cursor=${first.body.meta.nextCursor}`);
      expect(second.body.data[0].action).toBe('WORKER_APPROVE');
      expect(second.body.meta.nextCursor).toBeNull();
    });

    it('filters by action, entity, entityId, actor and time', async () => {
      const old = new Date(Date.now() - 10 * DAY_MS);
      await addLog({ createdAt: old });
      await addLog({ actorId: null, action: 'COMMISSION_CREATED', entity: 'Commission' });

      const byAction = await get('/admin/audit-logs?action=COMMISSION_CREATED');
      expect(byAction.body.data).toHaveLength(1);
      expect(byAction.body.data[0].actor).toBeNull();
      expect((await get('/admin/audit-logs?entity=Worker')).body.data).toHaveLength(1);
      expect((await get(`/admin/audit-logs?entityId=${workerId}`)).body.data).toHaveLength(2);
      expect((await get(`/admin/audit-logs?actorId=${admin.id}`)).body.data).toHaveLength(1);
      const recent = await get(
        `/admin/audit-logs?from=${new Date(Date.now() - DAY_MS).toISOString()}`,
      );
      expect(recent.body.data).toHaveLength(1);
    });

    it('rejects a bad filter and non-admins', async () => {
      const bad = await get('/admin/audit-logs?entity=Nope');
      expect(bad.status).toBe(400);
      expect(bad.body.error.details[0].path).toBe('query.entity');
      expect((await get('/admin/audit-logs', alice.auth)).status).toBe(403);
    });
  });
});
