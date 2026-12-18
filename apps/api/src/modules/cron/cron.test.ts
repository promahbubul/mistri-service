import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

const SECRET = 'cron-test-secret-that-is-long-enough-0123456789';
const DAY_MS = 24 * 60 * 60 * 1000;
const TAG = randomUUID().slice(0, 8);

describe('POST /internal/cron/:job auth', () => {
  // Refused before the database is touched.
  const app = createApp({
    env: { ...testEnv, CRON_SECRET: SECRET },
    logger: testLogger,
    prisma: {} as PrismaClient,
  });
  const post = (path: string, secret?: string) => {
    const req = request(app).post(`/api/v1/internal/cron${path}`);
    return secret === undefined ? req : req.set('X-Cron-Secret', secret);
  };

  it('needs the exact secret', async () => {
    expect((await post('/cleanup')).status).toBe(401);
    expect((await post('/cleanup', 'short')).status).toBe(401);
    const wrong = await post('/cleanup', `${SECRET.slice(0, -1)}X`);
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('answers 404 for an unknown job, but only with the secret', async () => {
    expect((await post('/nope', SECRET)).status).toBe(404);
    expect((await post('/nope')).status).toBe(401);
  });

  it('refuses every call when no secret is configured', async () => {
    const open = createApp({ env: testEnv, logger: testLogger, prisma: {} as PrismaClient });
    const response = await request(open)
      .post('/api/v1/internal/cron/cleanup')
      .set('X-Cron-Secret', SECRET);
    expect(response.status).toBe(401);
  });
});

describe.skipIf(!testDatabaseUrl)('cron jobs (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let counter = 0;

  const run = (job: string) =>
    request(app).post(`/api/v1/internal/cron/${job}`).set('X-Cron-Secret', SECRET);

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700004${String(100 + counter)}`;
    return prisma.user.create({ data: { phone, name: `ক্রন ${counter}`, role } });
  }

  async function createWorker() {
    const user = await createUser('WORKER');
    const worker = await prisma.worker.create({
      data: {
        userId: user.id,
        nidNumberEnc: 'v1.not.a.real',
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${user.id}/${randomUUID()}`,
        nidBackKey: `nid/${user.id}/${randomUUID()}`,
        status: 'APPROVED',
      },
    });
    return { id: worker.id, userId: user.id };
  }

  let customerId: string;
  let skillId: number;
  let areaId: number;

  async function addDue(workerId: string, amount: number, createdAt = new Date()) {
    counter += 1;
    const booking = await prisma.booking.create({
      data: {
        bookingNo: `C${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId,
        workerId,
        skillId,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: createdAt,
        status: 'CONFIRMED',
        finalAmount: amount * 10,
        confirmedAt: createdAt,
      },
    });
    await prisma.commission.create({
      data: {
        bookingId: booking.id,
        workerId,
        rateBps: 1000,
        baseAmount: amount * 10,
        amount,
        createdAt,
      },
    });
  }

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({ data: { slug: `cr-${TAG}`, nameBn: 'রাজমিস্ত্রী', nameEn: 'M' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `ক্র ${TAG}`, type: 'UNION' } })).id;
    app = createApp({ env: { ...testEnv, CRON_SECRET: SECRET }, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    customerId = (await createUser('CUSTOMER')).id;
  });

  it('reminds overdue workers and the admins once per Dhaka day', async () => {
    const admin = await createUser('ADMIN');
    const big = await createWorker();
    const old = await createWorker();
    const fine = await createWorker();
    // Far past any sane limit, by amount and by age.
    await addDue(big.id, 100_000_000);
    await addDue(old.id, 1_000, new Date(Date.now() - 400 * DAY_MS));
    await addDue(fine.id, 100);

    const first = await run('commission-reminder');
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      job: 'commission-reminder',
      workersReminded: 2,
      adminsNotified: 1,
      hasMore: false,
    });

    const reminders = await prisma.notification.findMany({
      where: { type: 'COMMISSION_OVERDUE' },
      select: { userId: true, body: true },
    });
    expect(reminders.map((row) => row.userId).sort()).toEqual([big.userId, old.userId].sort());
    expect(reminders.find((row) => row.userId === big.userId)?.body).toContain('৳');
    const summary = await prisma.notification.findMany({
      where: { type: 'COMMISSION_OVERDUE_SUMMARY' },
    });
    expect(summary).toHaveLength(1);
    expect(summary[0]?.userId).toBe(admin.id);
    expect(summary[0]?.body).toContain('২ জন');

    const second = await run('commission-reminder');
    expect(second.body.data).toMatchObject({ workersReminded: 0, adminsNotified: 0 });
    expect(await prisma.notification.count()).toBe(3);
  });

  it('cleans up old notifications, dead refresh tokens and stale push tokens', async () => {
    const user = await createUser('CUSTOMER');
    const longAgo = new Date(Date.now() - 400 * DAY_MS);
    const recently = new Date(Date.now() - DAY_MS);
    await prisma.notification.createMany({
      data: [
        { userId: user.id, type: 'BOOKING_CREATED', title: 'পুরনো', body: 'x', createdAt: longAgo },
        { userId: user.id, type: 'BOOKING_CREATED', title: 'নতুন', body: 'x' },
      ],
    });
    const token = (extra: { expiresAt: Date; revokedAt?: Date }) => ({
      userId: user.id,
      familyId: randomUUID(),
      tokenHash: randomBytes(32).toString('hex'),
      ...extra,
    });
    await prisma.refreshToken.createMany({
      data: [
        token({ expiresAt: longAgo }),
        token({ expiresAt: new Date(Date.now() + DAY_MS), revokedAt: longAgo }),
        // Revoked yesterday: kept for reuse detection even though it expired long ago.
        token({ expiresAt: longAgo, revokedAt: recently }),
        token({ expiresAt: new Date(Date.now() + DAY_MS) }),
      ],
    });
    await prisma.pushToken.createMany({
      data: [
        {
          userId: user.id,
          token: `ExponentPushToken[old-${TAG}]`,
          platform: 'ANDROID',
          lastSeenAt: longAgo,
        },
        { userId: user.id, token: `ExponentPushToken[new-${TAG}]`, platform: 'ANDROID' },
      ],
    });

    await prisma.smsLog.createMany({
      data: [
        { phone: '+8801700000001', purpose: 'TEST', status: 'SENT', createdAt: longAgo },
        { phone: '+8801700000001', purpose: 'TEST', status: 'SENT' },
      ],
    });

    const first = await run('cleanup');
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      job: 'cleanup',
      notificationsDeleted: 1,
      refreshTokensDeleted: 2,
      pushTokensDeleted: 1,
      smsLogsDeleted: 1,
      hasMore: false,
    });
    expect(await prisma.notification.count()).toBe(1);
    expect(await prisma.refreshToken.count()).toBe(2);
    expect(await prisma.pushToken.count()).toBe(1);
    expect(await prisma.smsLog.count()).toBe(1);

    const second = await run('cleanup');
    expect(second.body.data).toMatchObject({
      notificationsDeleted: 0,
      refreshTokensDeleted: 0,
      pushTokensDeleted: 0,
      smsLogsDeleted: 0,
    });
  });
});
