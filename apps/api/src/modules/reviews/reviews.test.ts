import { randomBytes, randomUUID } from 'node:crypto';

import type { Prisma, PrismaClient } from '../../db/index.ts';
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

describe.skipIf(!testDatabaseUrl)('POST /bookings/:id/review (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  type Account = { id: string; auth: string };
  let alice: Account;
  let bob: Account;
  let workerAccount: Account;
  let workerId: string;
  let counter = 0;

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'MANAGER', name: string) {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700000${String(700 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createBooking(extra: Partial<Prisma.BookingUncheckedCreateInput> = {}) {
    counter += 1;
    return prisma.booking.create({
      data: {
        bookingNo: `B${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: alice.id,
        workerId,
        skillId,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: new Date(Date.now() - 2 * DAY_MS),
        status: 'CONFIRMED',
        finalAmount: 100_000,
        confirmedAt: new Date(Date.now() - DAY_MS),
        ...extra,
      },
    });
  }

  const review = (auth: string, bookingId: string, body: object) =>
    request(app).post(`/api/v1/bookings/${bookingId}/review`).set('Authorization', auth).send(body);

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({ data: { slug: `t-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `ই ${TAG}`, type: 'UNION' } })).id;
    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    alice = await createUser('CUSTOMER', 'আলিয়া বেগম');
    bob = await createUser('CUSTOMER', 'বকুল মিয়া');
    workerAccount = await createUser('WORKER', 'করিম উদ্দিন');
    workerId = (
      await prisma.worker.create({
        data: {
          userId: workerAccount.id,
          nidNumberEnc: 'v1.not.a.real',
          nidNumberHash: randomBytes(32).toString('hex'),
          nidFrontKey: `nid/${workerAccount.id}/${randomUUID()}`,
          nidBackKey: `nid/${workerAccount.id}/${randomUUID()}`,
          status: 'APPROVED',
          workerCode: `T${TAG.slice(0, 6)}`,
        },
      })
    ).id;
  });

  it('saves the review and recomputes the worker rating from all reviews', async () => {
    const first = await createBooking();
    const res = await review(alice.auth, first.id, { rating: 5, comment: 'খুব ভালো কাজ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      bookingId: first.id,
      workerId,
      rating: 5,
      comment: 'খুব ভালো কাজ',
    });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'REVIEW_CREATED' } });
    expect(log).toMatchObject({ actorId: alice.id, entityId: res.body.data.id });

    const second = await createBooking();
    const blank = await review(alice.auth, second.id, { rating: 4, comment: '   ' });
    expect(blank.status).toBe(201);
    expect(blank.body.data.comment).toBeNull();

    const worker = await prisma.worker.findUniqueOrThrow({ where: { id: workerId } });
    expect(worker.avgRating.toNumber()).toBe(4.5);
    expect(worker.ratingCount).toBe(2);

    const listed = await request(app).get(`/api/v1/workers/${workerId}/reviews`);
    expect(listed.body.meta).toMatchObject({
      avgRating: 4.5,
      ratingCount: 2,
      breakdown: { '5': 1, '4': 1 },
    });
    expect(listed.body.data[0].customerName).toBe('আলিয়া');
  });

  it('allows one review per booking', async () => {
    const booking = await createBooking();
    expect((await review(alice.auth, booking.id, { rating: 5 })).status).toBe(201);
    const again = await review(alice.auth, booking.id, { rating: 1 });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('REVIEW_ALREADY_EXISTS');
    const worker = await prisma.worker.findUniqueOrThrow({ where: { id: workerId } });
    expect(worker.ratingCount).toBe(1);
  });

  it('refuses an unconfirmed booking and one confirmed too long ago', async () => {
    const completed = await createBooking({ status: 'COMPLETED', confirmedAt: null });
    const early = await review(alice.auth, completed.id, { rating: 5 });
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('REVIEW_NOT_ALLOWED');

    const old = await createBooking({ confirmedAt: new Date(Date.now() - 31 * DAY_MS) });
    const late = await review(alice.auth, old.id, { rating: 5 });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('REVIEW_WINDOW_CLOSED');
  });

  it("hides another customer's booking, refuses a worker and a bad rating", async () => {
    const booking = await createBooking();
    const other = await review(bob.auth, booking.id, { rating: 5 });
    expect(other.status).toBe(404);
    expect(other.body.error.code).toBe('BOOKING_NOT_FOUND');
    expect((await review(workerAccount.auth, booking.id, { rating: 5 })).status).toBe(403);
    const bad = await review(alice.auth, booking.id, { rating: 6 });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details[0].path).toBe('body.rating');
    expect(
      (await request(app).post(`/api/v1/bookings/${booking.id}/review`).send({ rating: 5 })).status,
    ).toBe(401);
  });

  it('lets the staff hide a review, which leaves the public list and the rating', async () => {
    const manager = await createUser('MANAGER', 'ম্যানেজার');
    const good = await createBooking();
    await review(alice.auth, good.id, { rating: 5 });
    const rude = await createBooking();
    const { id } = (await review(alice.auth, rude.id, { rating: 1, comment: 'খারাপ কথা' })).body
      .data as { id: string };
    const set = (auth: string, hidden: unknown) =>
      request(app).patch(`/api/v1/admin/reviews/${id}`).set('Authorization', auth).send({ hidden });
    const rating = async () => {
      const row = await prisma.worker.findUniqueOrThrow({ where: { id: workerId } });
      return [row.avgRating.toNumber(), row.ratingCount];
    };
    expect(await rating()).toEqual([3, 2]);

    const hidden = await set(manager.auth, true);
    expect(hidden.status).toBe(200);
    expect(hidden.body.data.hiddenAt).not.toBeNull();
    expect(await rating()).toEqual([5, 1]);
    const listed = await request(app).get(`/api/v1/workers/${workerId}/reviews`);
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.meta.breakdown['1']).toBe(0);

    const list = (query: string) =>
      request(app).get(`/api/v1/admin/reviews${query}`).set('Authorization', manager.auth);
    expect((await list('?hidden=true')).body.data).toMatchObject([
      { id, bookingNo: rude.bookingNo, worker: { name: 'করিম উদ্দিন' } },
    ]);
    expect((await list('?rating=5')).body.data).toHaveLength(1);

    // Twice is not an error and not a second audit row.
    expect((await set(manager.auth, true)).status).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: 'REVIEW_HIDDEN' } })).toBe(1);
    expect((await set(manager.auth, false)).body.data.hiddenAt).toBeNull();
    expect(await rating()).toEqual([3, 2]);
    expect((await set(alice.auth, true)).status).toBe(403);
    expect((await set(manager.auth, 'yes')).status).toBe(400);
  });
});
