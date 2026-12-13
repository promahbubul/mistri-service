import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { createPushSender } from '../../lib/push.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

const TAG = randomUUID().slice(0, 8);
const HOUR_MS = 60 * 60 * 1000;
// Made-up Expo token (AGENTS.md hard rule 3).
const WORKER_TOKEN = 'ExponentPushToken[eventtest0000000000001]';

describe.skipIf(!testDatabaseUrl)('notifications written by events (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  let counterBefore: number | null;
  type Account = { id: string; auth: string };
  let alice: Account;
  let admin1: Account;
  let admin2: Account;
  let workerUser: Account;
  let workerId: string;
  let counter = 0;
  const pushSend = vi.fn(async (messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> =>
    messages.map(() => ({ status: 'ok', id: 'r' })),
  );

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN', name: string) {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700000${String(900 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name, role } });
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
        skills: { create: [{ skillId }] },
        areas: { create: [{ areaId }] },
      },
    });
    return worker.id;
  }

  async function confirmedBooking() {
    counter += 1;
    return prisma.booking.create({
      data: {
        bookingNo: `E${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: alice.id,
        workerId,
        skillId,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: new Date(Date.now() - 2 * HOUR_MS),
        status: 'CONFIRMED',
        finalAmount: 100_000,
        confirmedAt: new Date(),
      },
    });
  }

  const inbox = (userId: string) =>
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
  const types = async (userId: string) => (await inbox(userId)).map((n) => n.type);
  const post = (path: string, auth: string, body: object = {}) =>
    request(app).post(`/api/v1${path}`).set('Authorization', auth).send(body);

  beforeAll(async () => {
    prisma = createTestPrisma();
    const row = await prisma.counter.findUnique({ where: { name: 'booking_no' } });
    counterBefore = row?.value ?? null;
    skillId = (
      await prisma.skill.create({ data: { slug: `n-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `এন ${TAG}`, type: 'UNION' } })).id;
    const push = createPushSender({
      transport: { chunk: (messages) => [messages], send: pushSend },
      logger: testLogger,
      retryDelayMs: 0,
    });
    app = createApp({ env: testEnv, logger: testLogger, prisma, push });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    if (counterBefore === null) {
      await prisma.counter.deleteMany({ where: { name: 'booking_no' } });
    } else {
      await prisma.counter.update({
        where: { name: 'booking_no' },
        data: { value: counterBefore },
      });
    }
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    pushSend.mockClear();
    alice = await createUser('CUSTOMER', 'আলিয়া বেগম');
    admin1 = await createUser('ADMIN', 'প্রথম অ্যাডমিন');
    admin2 = await createUser('ADMIN', 'দ্বিতীয় অ্যাডমিন');
    workerUser = await createUser('WORKER', 'করিম উদ্দিন');
    workerId = await createWorker(workerUser.id, 'APPROVED');
  });

  it('notifies each step of a booking, never the actor, and pushes after commit', async () => {
    await prisma.pushToken.create({
      data: { userId: workerUser.id, token: WORKER_TOKEN, platform: 'ANDROID' },
    });

    const created = await post('/bookings', alice.auth, {
      skillId,
      areaId,
      address: 'বাসা ১২, ফুলবাড়িয়া বাজার রোড',
      description: 'রান্নাঘরের পাইপ দিয়ে পানি পড়ছে',
      scheduledAt: new Date(Date.now() + 3 * HOUR_MS).toISOString(),
    });
    expect(created.status).toBe(201);
    const bookingId: string = created.body.data.id;
    const bookingNo: string = created.body.data.bookingNo;
    expect(await types(admin1.id)).toEqual(['BOOKING_CREATED']);
    expect(await types(admin2.id)).toEqual(['BOOKING_CREATED']);
    expect(await types(alice.id)).toEqual([]);

    const assigned = await post(`/admin/bookings/${bookingId}/assign`, admin1.auth, { workerId });
    expect(assigned.status).toBe(200);
    const [assignedNote] = await inbox(workerUser.id);
    expect(assignedNote?.type).toBe('BOOKING_ASSIGNED');
    expect(assignedNote?.body).toContain(bookingNo);
    expect(assignedNote?.data).toEqual({ bookingId });
    await vi.waitFor(() => expect(pushSend).toHaveBeenCalled());
    expect(pushSend.mock.calls[0]?.[0][0]).toMatchObject({ to: WORKER_TOKEN, title: 'নতুন কাজ' });

    expect((await post(`/bookings/${bookingId}/accept`, workerUser.auth)).status).toBe(200);
    const [accepted] = await inbox(alice.id);
    expect(accepted?.type).toBe('BOOKING_ACCEPTED');
    expect(accepted?.body).toContain('করিম উদ্দিন');

    const cancelled = await post(`/bookings/${bookingId}/cancel`, admin1.auth, {
      reason: 'গ্রাহক আর চান না',
    });
    expect(cancelled.status).toBe(200);
    expect(await types(alice.id)).toEqual(['BOOKING_ACCEPTED', 'BOOKING_CANCELLED']);
    expect(await types(workerUser.id)).toEqual(['BOOKING_ASSIGNED', 'BOOKING_CANCELLED']);
    expect(await types(admin2.id)).toEqual(['BOOKING_CREATED', 'BOOKING_CANCELLED']);
    // The admin who cancelled is not told about their own action.
    expect(await types(admin1.id)).toEqual(['BOOKING_CREATED']);
  });

  it('writes nothing when the action fails', async () => {
    const booking = await confirmedBooking();
    const response = await post(`/bookings/${booking.id}/accept`, workerUser.auth);
    expect(response.status).toBe(409);
    expect(await prisma.notification.count()).toBe(0);
  });

  it('tells the worker about approval, with the new worker code', async () => {
    const applicant = await createUser('WORKER', 'নতুন মিস্ত্রী');
    const applicantWorkerId = await createWorker(applicant.id, 'PENDING_VERIFICATION');

    const response = await post(`/admin/workers/${applicantWorkerId}/approve`, admin1.auth);
    expect(response.status).toBe(200);
    const [note] = await inbox(applicant.id);
    expect(note?.type).toBe('WORKER_APPROVED');
    expect(note?.body).toContain(response.body.data.workerCode);
    expect(note?.data).toEqual({ workerId: applicantWorkerId });
  });

  it('tells the worker about a review and a waived commission', async () => {
    const booking = await confirmedBooking();
    expect((await post(`/bookings/${booking.id}/review`, alice.auth, { rating: 5 })).status).toBe(
      201,
    );
    const commission = await prisma.commission.create({
      data: { bookingId: booking.id, workerId, rateBps: 1000, baseAmount: 100_000, amount: 10_000 },
    });
    expect(
      (
        await post(`/admin/commissions/${commission.id}/waive`, admin1.auth, {
          reason: 'প্রথম কাজের ছাড়',
        })
      ).status,
    ).toBe(200);

    const notes = await inbox(workerUser.id);
    expect(notes.map((n) => n.type)).toEqual(['REVIEW_RECEIVED', 'COMMISSION_WAIVED']);
    expect(notes[0]?.body).toContain('আলিয়া বেগম');
    expect(notes[1]?.body).toContain(booking.bookingNo);
    expect(notes[1]?.data).toEqual({ commissionId: commission.id, bookingId: booking.id });
  });

  it('tells admins about a settlement and the worker about the review', async () => {
    const booking = await confirmedBooking();
    const commission = await prisma.commission.create({
      data: { bookingId: booking.id, workerId, rateBps: 1000, baseAmount: 100_000, amount: 10_000 },
    });
    const submitted = await post('/commissions/settlements', workerUser.auth, {
      commissionIds: [commission.id],
      amount: 10_000,
      method: 'BKASH',
      trxId: `trx${TAG}`,
      senderAccount: '01700000999',
    });
    expect(submitted.status).toBe(201);
    const settlementId: string = submitted.body.data.id;
    expect(await types(admin1.id)).toEqual(['SETTLEMENT_SUBMITTED']);
    expect(await types(admin2.id)).toEqual(['SETTLEMENT_SUBMITTED']);

    const reviewed = await post(`/admin/settlements/${settlementId}/review`, admin1.auth, {
      decision: 'VERIFIED',
    });
    expect(reviewed.status).toBe(200);
    const [note] = await inbox(workerUser.id);
    expect(note?.type).toBe('SETTLEMENT_VERIFIED');
    expect(note?.data).toEqual({ settlementId });
  });
});
