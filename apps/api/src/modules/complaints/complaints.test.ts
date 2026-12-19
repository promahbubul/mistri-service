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
const HOUR_MS = 60 * 60 * 1000;
const DESCRIPTION = 'মিস্ত্রী সময়মতো আসেননি, দুই ঘণ্টা দেরি করেছেন';

describe.skipIf(!testDatabaseUrl)('complaints (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  type Account = { id: string; auth: string };
  let alice: Account;
  let bob: Account;
  let admin: Account;
  let workerUser: Account;
  let workerId: string;
  let counter = 0;

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN', name: string) {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700001${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createBooking(extra: Partial<Prisma.BookingUncheckedCreateInput> = {}) {
    counter += 1;
    return prisma.booking.create({
      data: {
        bookingNo: `C${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: alice.id,
        workerId,
        skillId,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: new Date(Date.now() - 2 * HOUR_MS),
        status: 'IN_PROGRESS',
        ...extra,
      },
    });
  }

  const file = (auth: string, body: object) =>
    request(app).post('/api/v1/complaints').set('Authorization', auth).send(body);
  const patch = (id: string, body: object, auth = admin.auth) =>
    request(app).patch(`/api/v1/admin/complaints/${id}`).set('Authorization', auth).send(body);

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({ data: { slug: `c-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `সি ${TAG}`, type: 'UNION' } })).id;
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
    admin = await createUser('ADMIN', 'অ্যাডমিন');
    workerUser = await createUser('WORKER', 'করিম উদ্দিন');
    workerId = (
      await prisma.worker.create({
        data: {
          userId: workerUser.id,
          nidNumberEnc: 'v1.not.a.real',
          nidNumberHash: randomBytes(32).toString('hex'),
          nidFrontKey: `nid/${workerUser.id}/${randomUUID()}`,
          nidBackKey: `nid/${workerUser.id}/${randomUUID()}`,
          status: 'APPROVED',
        },
      })
    ).id;
  });

  describe('POST /complaints', () => {
    it('files a booking complaint against the other party and tells the admins', async () => {
      const booking = await createBooking();
      const response = await file(alice.auth, { bookingId: booking.id, description: DESCRIPTION });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        booking: { id: booking.id, bookingNo: booking.bookingNo },
        raisedBy: { id: alice.id, name: 'আলিয়া বেগম', role: 'CUSTOMER' },
        against: { id: workerUser.id, name: 'করিম উদ্দিন', role: 'WORKER' },
        status: 'OPEN',
        resolution: null,
      });
      // Users never see phone numbers.
      expect(response.body.data.raisedBy.phone).toBeUndefined();
      const [note] = await prisma.notification.findMany({ where: { userId: admin.id } });
      expect(note?.type).toBe('COMPLAINT_RECEIVED');
      expect(note?.body).toContain(booking.bookingNo);

      // The worker's complaint about the same booking is against the customer.
      const fromWorker = await file(workerUser.auth, {
        bookingId: booking.id,
        description: DESCRIPTION,
      });
      expect(fromWorker.body.data.against.id).toBe(alice.id);
    });

    it('files a general complaint without a booking', async () => {
      const response = await file(alice.auth, { description: DESCRIPTION });
      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({ booking: null, against: null });
    });

    it('allows one open complaint per user per booking', async () => {
      const booking = await createBooking();
      await file(alice.auth, { bookingId: booking.id, description: DESCRIPTION });
      const second = await file(alice.auth, { bookingId: booking.id, description: DESCRIPTION });
      expect(second.status).toBe(409);
      expect(second.body.error.code).toBe('COMPLAINT_ALREADY_OPEN');
    });

    it("404s on someone else's booking", async () => {
      const booking = await createBooking();
      const response = await file(bob.auth, { bookingId: booking.id, description: DESCRIPTION });
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
    });

    it('rejects a short description, an admin and an anonymous caller', async () => {
      const short = await file(alice.auth, { description: 'খারাপ' });
      expect(short.status).toBe(400);
      expect(short.body.error.details[0].path).toBe('body.description');
      expect((await file(admin.auth, { description: DESCRIPTION })).status).toBe(403);
      expect((await request(app).post('/api/v1/complaints').send({})).status).toBe(401);
    });
  });

  describe('lists', () => {
    it('shows users only what they filed; admins everything, with filters and phones', async () => {
      const booking = await createBooking();
      await file(alice.auth, { bookingId: booking.id, description: DESCRIPTION });
      await file(bob.auth, { description: DESCRIPTION });

      const mine = await request(app).get('/api/v1/complaints').set('Authorization', alice.auth);
      expect(mine.status).toBe(200);
      expect(mine.body.data).toHaveLength(1);
      expect(mine.body.meta.nextCursor).toBeNull();

      const all = await request(app)
        .get('/api/v1/admin/complaints')
        .set('Authorization', admin.auth);
      expect(all.body.data).toHaveLength(2);
      expect(all.body.data[0].raisedBy.phone).toEqual(expect.any(String));

      const { id } = all.body.data[0] as { id: string };
      const one = (complaintId: string, auth: string) =>
        request(app).get(`/api/v1/admin/complaints/${complaintId}`).set('Authorization', auth);
      expect((await one(id, admin.auth)).body.data).toEqual(all.body.data[0]);
      expect((await one(randomUUID(), admin.auth)).status).toBe(404);
      expect((await one(id, alice.auth)).status).toBe(403);

      const found = await request(app)
        .get('/api/v1/admin/complaints')
        .query({ q: all.body.data[0].raisedBy.phone.slice(-9) })
        .set('Authorization', admin.auth);
      expect(found.body.data.map((row: { id: string }) => row.id)).toContain(id);

      // userId matches the raiser or the one complained against.
      const aboutWorker = await request(app)
        .get(`/api/v1/admin/complaints?userId=${workerUser.id}`)
        .set('Authorization', admin.auth);
      expect(aboutWorker.body.data).toHaveLength(1);

      const page = await request(app)
        .get('/api/v1/admin/complaints?limit=1')
        .set('Authorization', admin.auth);
      expect(page.body.data).toHaveLength(1);
      const next = await request(app)
        .get(`/api/v1/admin/complaints?limit=1&cursor=${page.body.meta.nextCursor}`)
        .set('Authorization', admin.auth);
      expect(next.body.data).toHaveLength(1);
      expect(next.body.data[0].id).not.toBe(page.body.data[0].id);

      const forbidden = await request(app)
        .get('/api/v1/admin/complaints')
        .set('Authorization', alice.auth);
      expect(forbidden.status).toBe(403);
    });
  });

  describe('PATCH /admin/complaints/:id', () => {
    it('moves OPEN → IN_REVIEW → RESOLVED, audits, and tells the raiser', async () => {
      const filed = await file(alice.auth, { description: DESCRIPTION });
      const id: string = filed.body.data.id;

      const review = await patch(id, { status: 'IN_REVIEW' });
      expect(review.status).toBe(200);
      expect(review.body.data.status).toBe('IN_REVIEW');

      const resolved = await patch(id, {
        status: 'RESOLVED',
        resolution: 'মিস্ত্রীকে সতর্ক করা হয়েছে',
      });
      expect(resolved.status).toBe(200);
      expect(resolved.body.data).toMatchObject({
        status: 'RESOLVED',
        resolution: 'মিস্ত্রীকে সতর্ক করা হয়েছে',
        resolvedBy: { id: admin.id },
      });
      expect(await prisma.auditLog.count({ where: { entityId: id } })).toBe(2);
      const [note] = await prisma.notification.findMany({ where: { userId: alice.id } });
      expect(note?.type).toBe('COMPLAINT_RESOLVED');
      expect(note?.body).toContain('মিস্ত্রীকে সতর্ক করা হয়েছে');

      const again = await patch(id, { status: 'REJECTED', resolution: 'না' });
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('COMPLAINT_STATUS_CONFLICT');
    });

    it('requires a resolution to close, and 404s on an unknown id', async () => {
      const filed = await file(alice.auth, { description: DESCRIPTION });
      const missing = await patch(filed.body.data.id, { status: 'REJECTED' });
      expect(missing.status).toBe(400);
      expect(missing.body.error.details[0].path).toBe('body.resolution');
      expect((await patch(randomUUID(), { status: 'IN_REVIEW' })).status).toBe(404);
    });
  });

  describe('booking disputes', () => {
    it('DISPUTE files a complaint that closes only through RESOLVE', async () => {
      const booking = await createBooking({
        status: 'COMPLETED',
        finalAmount: 100_000,
        completedAt: new Date(),
      });
      const disputed = await request(app)
        .post(`/api/v1/bookings/${booking.id}/dispute`)
        .set('Authorization', alice.auth)
        .send({ reason: 'কাজ ঠিকমতো হয়নি, পানি এখনো পড়ছে' });
      expect(disputed.status).toBe(200);

      const complaint = await prisma.complaint.findFirstOrThrow({
        where: { bookingId: booking.id },
      });
      expect(complaint).toMatchObject({
        raisedById: alice.id,
        againstUserId: workerUser.id,
        status: 'OPEN',
        description: 'কাজ ঠিকমতো হয়নি, পানি এখনো পড়ছে',
      });

      // Closing it directly would leave the booking stuck in DISPUTED.
      const direct = await patch(complaint.id, { status: 'RESOLVED', resolution: 'মিটে গেছে' });
      expect(direct.status).toBe(409);
      expect((await patch(complaint.id, { status: 'IN_REVIEW' })).status).toBe(200);

      const resolved = await request(app)
        .post(`/api/v1/admin/bookings/${booking.id}/resolve`)
        .set('Authorization', admin.auth)
        .send({ note: 'দুই পক্ষের সাথে কথা হয়েছে', paymentMethod: 'CASH' });
      expect(resolved.status).toBe(200);
      const closed = await prisma.complaint.findUniqueOrThrow({ where: { id: complaint.id } });
      expect(closed).toMatchObject({
        status: 'RESOLVED',
        resolution: 'দুই পক্ষের সাথে কথা হয়েছে',
        resolvedById: admin.id,
      });
    });

    it('cancelling a DISPUTED booking closes the complaint', async () => {
      const booking = await createBooking({
        status: 'COMPLETED',
        finalAmount: 100_000,
        completedAt: new Date(),
      });
      await request(app)
        .post(`/api/v1/bookings/${booking.id}/dispute`)
        .set('Authorization', alice.auth)
        .send({ reason: 'কাজ ঠিকমতো হয়নি, পানি এখনো পড়ছে' });
      const cancelled = await request(app)
        .post(`/api/v1/bookings/${booking.id}/cancel`)
        .set('Authorization', admin.auth)
        .send({ reason: 'গ্রাহককে টাকা ফেরত দেওয়া হয়েছে' });
      expect(cancelled.status).toBe(200);
      const complaint = await prisma.complaint.findFirstOrThrow({
        where: { bookingId: booking.id },
      });
      expect(complaint.status).toBe('RESOLVED');
      expect(complaint.resolution).toBe('গ্রাহককে টাকা ফেরত দেওয়া হয়েছে');
    });
  });
});
