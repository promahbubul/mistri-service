import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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

describe.skipIf(!testDatabaseUrl)('workers: dashboard and earnings (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  let workerId: string;
  let customerId: string;
  const auth = { worker: '', pending: '', customer: '' };
  let bookingCounter = 0;

  async function createUser(phone: string, role: 'CUSTOMER' | 'WORKER') {
    const user = await prisma.user.create({ data: { phone, name: 'রহিম মিয়া', role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createWorker(userId: string, status: 'APPROVED' | 'PENDING_VERIFICATION') {
    const worker = await prisma.worker.create({
      data: {
        userId,
        nidNumberEnc: 'v1.not.a.real',
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${userId}/${randomUUID()}`,
        nidBackKey: `nid/${userId}/${randomUUID()}`,
        status,
        totalJobs: 3,
        ratingCount: 2,
        availability: 'ONLINE',
      },
    });
    return worker.id;
  }

  async function booking(
    status: 'ASSIGNED' | 'ACCEPTED' | 'IN_PROGRESS' | 'CONFIRMED' | 'DISPUTED',
    extra: {
      confirmedAt?: Date;
      finalAmount?: number;
      commission?: { amount: number; status: 'DUE' | 'PAID' | 'WAIVED'; createdAt?: Date };
    } = {},
  ) {
    bookingCounter += 1;
    const row = await prisma.booking.create({
      data: {
        bookingNo: `T${TAG}-${bookingCounter}`,
        customerId,
        workerId,
        skillId,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: new Date(),
        status,
        confirmedAt: extra.confirmedAt ?? null,
        finalAmount: extra.finalAmount ?? null,
      },
    });
    if (extra.commission) {
      await prisma.commission.create({
        data: {
          bookingId: row.id,
          workerId,
          rateBps: 1000,
          baseAmount: extra.finalAmount ?? 0,
          ...extra.commission,
        },
      });
    }
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetAuthTables(prisma);
    skillId = (
      await prisma.skill.create({
        data: { slug: `test-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'Plumber' },
      })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `ইউনিয়ন ${TAG}`, type: 'UNION' } })).id;

    // Made-up test numbers (AGENTS.md hard rule 3).
    const worker = await createUser('+8801700000301', 'WORKER');
    const pending = await createUser('+8801700000302', 'WORKER');
    const customer = await createUser('+8801700000303', 'CUSTOMER');
    auth.worker = worker.auth;
    auth.pending = pending.auth;
    auth.customer = customer.auth;
    customerId = customer.id;
    workerId = await createWorker(worker.id, 'APPROVED');
    await createWorker(pending.id, 'PENDING_VERIFICATION');

    // October (Dhaka): due commission from 40 days ago, so the dues are overdue.
    await booking('CONFIRMED', {
      confirmedAt: new Date('2026-10-10T06:00:00Z'),
      finalAmount: 100_000,
      commission: { amount: 10_000, status: 'DUE', createdAt: new Date(Date.now() - 40 * DAY_MS) },
    });
    // 31 Oct 18:30 UTC is 1 Nov 00:30 in Dhaka: a November job. Waived commission counts 0.
    await booking('CONFIRMED', {
      confirmedAt: new Date('2026-10-31T18:30:00Z'),
      finalAmount: 200_000,
      commission: { amount: 20_000, status: 'WAIVED' },
    });
    // This month.
    await booking('CONFIRMED', {
      confirmedAt: new Date(),
      finalAmount: 50_000,
      commission: { amount: 5_000, status: 'PAID' },
    });
    // Never counted as earnings.
    await booking('DISPUTED', {
      confirmedAt: new Date('2026-10-12T06:00:00Z'),
      finalAmount: 999_000,
    });
    await booking('ASSIGNED');
    await booking('ACCEPTED');
    await booking('IN_PROGRESS');

    await prisma.commissionSettlement.create({
      data: {
        workerId,
        amount: 5_000,
        method: 'BKASH',
        trxId: 'TESTTRX001',
        status: 'VERIFIED',
        createdAt: new Date('2026-11-05T04:00:00Z'),
        verifiedAt: new Date('2026-11-06T04:00:00Z'),
      },
    });
    await prisma.commissionSettlement.create({
      data: {
        workerId,
        amount: 1_000,
        method: 'NAGAD',
        trxId: 'TESTTRX000',
        createdAt: new Date('2026-09-05T04:00:00Z'),
      },
    });

    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  describe('GET /workers/me/dashboard', () => {
    it('counts bookings, this month and overdue commission', async () => {
      const res = await request(app)
        .get('/api/v1/workers/me/dashboard')
        .set('Authorization', auth.worker);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        newBookings: 1,
        activeBookings: 2,
        completedJobs: 3,
        thisMonthEarnings: 45_000,
        commission: { dueTotal: 10_000, dueCount: 1, overdue: true },
        rating: { avgRating: 0, ratingCount: 2 },
        availability: 'ONLINE',
      });
    });

    it('returns 403 to a pending worker and a customer, 401 without a token', async () => {
      const pending = await request(app)
        .get('/api/v1/workers/me/dashboard')
        .set('Authorization', auth.pending);
      expect(pending.status).toBe(403);
      expect(pending.body.error.code).toBe('WORKER_NOT_APPROVED');
      const customer = await request(app)
        .get('/api/v1/workers/me/dashboard')
        .set('Authorization', auth.customer);
      expect(customer.status).toBe(403);
      expect((await request(app).get('/api/v1/workers/me/dashboard')).status).toBe(401);
    });
  });

  describe('GET /workers/me/earnings', () => {
    const earnings = (query: Record<string, string>) =>
      request(app)
        .get('/api/v1/workers/me/earnings')
        .query(query)
        .set('Authorization', auth.worker);

    it('sums confirmed jobs by Dhaka month and lists payments in the range', async () => {
      const res = await earnings({ from: '2026-10-01', to: '2026-11-30' });
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        range: { from: '2026-10-01', to: '2026-11-30' },
        summary: { jobs: 2, gross: 300_000, commission: 10_000, net: 290_000 },
        months: [
          { month: '2026-10', jobs: 1, gross: 100_000, commission: 10_000, net: 90_000 },
          { month: '2026-11', jobs: 1, gross: 200_000, commission: 0, net: 200_000 },
        ],
        payments: [
          {
            id: expect.any(String),
            amount: 5_000,
            method: 'BKASH',
            trxId: 'TESTTRX001',
            status: 'VERIFIED',
            createdAt: '2026-11-05T04:00:00.000Z',
            verifiedAt: '2026-11-06T04:00:00.000Z',
          },
        ],
      });
    });

    it('cuts at Dhaka midnight and lists empty months', async () => {
      const october = await earnings({ from: '2026-10-31', to: '2026-10-31' });
      expect(october.body.data.summary.jobs).toBe(0);
      const range = await earnings({ from: '2026-08-15', to: '2026-10-15' });
      expect(range.body.data.months.map((m: { month: string }) => m.month)).toEqual([
        '2026-08',
        '2026-09',
        '2026-10',
      ]);
      expect(range.body.data.payments).toHaveLength(1);
      const newYear = await earnings({ from: '2025-12-20', to: '2026-01-10' });
      expect(newYear.body.data.months.map((m: { month: string }) => m.month)).toEqual([
        '2025-12',
        '2026-01',
      ]);
    });

    it('defaults to this month', async () => {
      const res = await earnings({});
      expect(res.status).toBe(200);
      expect(res.body.data.summary).toEqual({
        jobs: 1,
        gross: 50_000,
        commission: 5_000,
        net: 45_000,
      });
    });

    it('returns 400 for one date only or a reversed range', async () => {
      const one = await earnings({ from: '2026-10-01' });
      expect(one.status).toBe(400);
      expect(one.body.error.details[0].path).toBe('query.to');
      expect((await earnings({ from: '2026-11-01', to: '2026-10-01' })).status).toBe(400);
    });
  });
});
