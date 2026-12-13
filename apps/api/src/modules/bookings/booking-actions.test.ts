import { randomBytes, randomUUID } from 'node:crypto';

import { Prisma, type PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { loadCommissionSettings } from '../../lib/commission-settings.ts';
import { createStorage, type CloudinaryAdmin } from '../../lib/storage.ts';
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

describe.skipIf(!testDatabaseUrl)('bookings: cancel, assign, unassign (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let otherSkillId: number;
  let unionId: number;
  let wardId: number;
  let farUnionId: number;
  type Account = { id: string; auth: string };
  let alice: Account;
  let bob: Account;
  let admin: Account;
  let workerAccount: Account;
  // inWard: the booking's ward; inUnion: the union around it; far: another union.
  const w = { inWard: '', inUnion: '', far: '', pending: '', noSkill: '' };
  let counter = 0;
  const at = new Date(Date.now() + 24 * HOUR_MS);

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700000${String(600 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `ব্যবহারকারী ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createWorker(opts: {
    userId?: string;
    status?: 'APPROVED' | 'PENDING_VERIFICATION';
    skill?: number;
    area: number;
    rating?: string;
    online?: boolean;
  }) {
    const userId = opts.userId ?? (await createUser('WORKER')).id;
    const worker = await prisma.worker.create({
      data: {
        userId,
        nidNumberEnc: 'v1.not.a.real',
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${userId}/${randomUUID()}`,
        nidBackKey: `nid/${userId}/${randomUUID()}`,
        status: opts.status ?? 'APPROVED',
        availability: opts.online ? 'ONLINE' : 'OFFLINE',
        avgRating: new Prisma.Decimal(opts.rating ?? '0'),
        skills: { create: [{ skillId: opts.skill ?? skillId }] },
        areas: { create: [{ areaId: opts.area }] },
      },
    });
    return worker.id;
  }

  async function createBooking(extra: Partial<Prisma.BookingUncheckedCreateInput> = {}) {
    counter += 1;
    const booking = await prisma.booking.create({
      data: {
        bookingNo: `B${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: alice.id,
        skillId,
        areaId: wardId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজ',
        scheduledAt: at,
        ...extra,
      },
    });
    return booking;
  }

  const action = (auth: string, path: string, body: object = {}) =>
    request(app).post(`/api/v1${path}`).set('Authorization', auth).send(body);

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({ data: { slug: `t-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    otherSkillId = (
      await prisma.skill.create({ data: { slug: `o-${TAG}`, nameBn: 'রং', nameEn: 'Paint' } })
    ).id;
    unionId = (await prisma.area.create({ data: { nameBn: `ই ${TAG}`, type: 'UNION' } })).id;
    wardId = (
      await prisma.area.create({ data: { nameBn: `ও ${TAG}`, type: 'WARD', parentId: unionId } })
    ).id;
    farUnionId = (await prisma.area.create({ data: { nameBn: `দূর ${TAG}`, type: 'UNION' } })).id;
    // Fake Cloudinary: every uploaded photo exists.
    const cloudinaryAdmin = {
      resource: vi.fn<CloudinaryAdmin['resource']>(async (_id, { resourceType }) =>
        resourceType === 'image' ? { bytes: 100_000, format: 'jpg' } : null,
      ),
      destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
    };
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage(
        { cloudName: 'demo-cloud', apiKey: '1', apiSecret: 'test-secret', folder: 'mistri-test' },
        cloudinaryAdmin,
      ),
    });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.deleteMany({ where: { id: { in: [skillId, otherSkillId] } } });
    await prisma.area.delete({ where: { id: wardId } });
    await prisma.area.deleteMany({ where: { id: { in: [unionId, farUnionId] } } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    alice = await createUser('CUSTOMER');
    bob = await createUser('CUSTOMER');
    admin = await createUser('ADMIN');
    workerAccount = await createUser('WORKER');
    w.inWard = await createWorker({ userId: workerAccount.id, area: wardId, rating: '4' });
    w.inUnion = await createWorker({ area: unionId, rating: '3', online: true });
    w.far = await createWorker({ area: farUnionId, rating: '5' });
    w.pending = await createWorker({ area: wardId, status: 'PENDING_VERIFICATION' });
    w.noSkill = await createWorker({ area: wardId, skill: otherSkillId });
  });

  describe('POST /bookings/:id/cancel', () => {
    it('lets the customer cancel with a reason, once', async () => {
      const booking = await createBooking();
      const res = await action(alice.auth, `/bookings/${booking.id}/cancel`, {
        reason: 'অন্য কাউকে দিয়ে করিয়েছি',
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        status: 'CANCELLED',
        cancelledReason: 'অন্য কাউকে দিয়ে করিয়েছি',
        actions: [],
      });
      expect(res.body.data.cancelledAt).not.toBeNull();
      expect(res.body.data.timeline.at(-1)).toMatchObject({
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        note: 'অন্য কাউকে দিয়ে করিয়েছি',
      });
      expect(await prisma.auditLog.count()).toBe(0);

      const again = await action(alice.auth, `/bookings/${booking.id}/cancel`, { reason: 'আবার' });
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('BOOKING_STATUS_CONFLICT');
    });

    it('needs a reason, hides other customers and refuses workers', async () => {
      const booking = await createBooking();
      const noReason = await action(alice.auth, `/bookings/${booking.id}/cancel`, {});
      expect(noReason.status).toBe(400);
      expect(noReason.body.error.details[0].path).toBe('body.reason');
      const other = await action(bob.auth, `/bookings/${booking.id}/cancel`, { reason: 'না' });
      expect(other.status).toBe(404);
      const worker = await action(workerAccount.auth, `/bookings/${booking.id}/cancel`, {
        reason: 'না',
      });
      expect(worker.status).toBe(403);
    });

    it('lets only the admin cancel work in progress, audit logged', async () => {
      const booking = await createBooking({ workerId: w.inWard, status: 'IN_PROGRESS' });
      const customer = await action(alice.auth, `/bookings/${booking.id}/cancel`, { reason: 'না' });
      expect(customer.status).toBe(409);
      const res = await action(admin.auth, `/bookings/${booking.id}/cancel`, {
        reason: 'জরুরি অবস্থা',
      });
      expect(res.status).toBe(200);
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'BOOKING_CANCEL' } });
      expect(log).toMatchObject({ actorId: admin.id, entityId: booking.id });
    });
  });

  describe('POST /admin/bookings/:id/assign', () => {
    it('assigns an approved worker with the skill, with a timeline note and audit log', async () => {
      const booking = await createBooking();
      const res = await action(admin.auth, `/admin/bookings/${booking.id}/assign`, {
        workerId: w.inWard,
        note: 'ফোনে কথা হয়েছে',
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: 'ASSIGNED', worker: { id: w.inWard } });
      expect(res.body.data.assignedAt).not.toBeNull();
      expect(res.body.data.timeline.at(-1).note).toBe('ফোনে কথা হয়েছে');
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'BOOKING_ASSIGN' } });
      expect(log.after).toMatchObject({ status: 'ASSIGNED', workerId: w.inWard });

      // The worker now sees it; assigning again is a conflict.
      const mine = await request(app)
        .get('/api/v1/bookings')
        .set('Authorization', workerAccount.auth);
      expect(mine.body.data.map((b: { id: string }) => b.id)).toEqual([booking.id]);
      const again = await action(admin.auth, `/admin/bookings/${booking.id}/assign`, {
        workerId: w.inUnion,
      });
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('BOOKING_STATUS_CONFLICT');
    });

    it('refuses a pending worker and one without the skill', async () => {
      const booking = await createBooking();
      for (const workerId of [w.pending, w.noSkill, randomUUID()]) {
        const res = await action(admin.auth, `/admin/bookings/${booking.id}/assign`, { workerId });
        expect(res.status).toBe(400);
        expect(res.body.error.details[0].path).toBe('body.workerId');
      }
    });

    it('refuses a worker busy at that time, allows one free later', async () => {
      const busy = await createBooking({
        workerId: w.inWard,
        status: 'ACCEPTED',
        scheduledAt: new Date(at.getTime() + HOUR_MS),
      });
      const booking = await createBooking();
      const clash = await action(admin.auth, `/admin/bookings/${booking.id}/assign`, {
        workerId: w.inWard,
      });
      expect(clash.status).toBe(409);
      expect(clash.body.error.code).toBe('WORKER_SCHEDULE_CLASH');
      expect(clash.body.error.details[0].message).toBe(busy.bookingNo);

      const later = await createBooking({ scheduledAt: new Date(at.getTime() + 4 * HOUR_MS) });
      const ok = await action(admin.auth, `/admin/bookings/${later.id}/assign`, {
        workerId: w.inWard,
      });
      expect(ok.status).toBe(200);
    });

    it('lets only one of two parallel assigns of one worker at one time succeed', async () => {
      const a = await createBooking();
      const b = await createBooking();
      const results = await Promise.all([
        action(admin.auth, `/admin/bookings/${a.id}/assign`, { workerId: w.inWard }),
        action(admin.auth, `/admin/bookings/${b.id}/assign`, { workerId: w.inWard }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await prisma.booking.count({ where: { workerId: w.inWard } })).toBe(1);
    });

    it('returns 403 to a customer', async () => {
      const booking = await createBooking();
      const res = await action(alice.auth, `/admin/bookings/${booking.id}/assign`, {
        workerId: w.inWard,
      });
      expect(res.status).toBe(403);
    });
  });

  describe('POST /admin/bookings/:id/unassign', () => {
    it('puts an accepted booking back to PENDING without a worker', async () => {
      const booking = await createBooking({
        workerId: w.inWard,
        status: 'ACCEPTED',
        assignedAt: new Date(),
        acceptedAt: new Date(),
      });
      const noReason = await action(admin.auth, `/admin/bookings/${booking.id}/unassign`, {});
      expect(noReason.status).toBe(400);
      const res = await action(admin.auth, `/admin/bookings/${booking.id}/unassign`, {
        reason: 'মিস্ত্রী অসুস্থ',
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        status: 'PENDING',
        worker: null,
        assignedAt: null,
        acceptedAt: null,
      });
      const mine = await request(app)
        .get('/api/v1/bookings')
        .set('Authorization', workerAccount.auth);
      expect(mine.body.data).toEqual([]);
    });
  });

  describe('GET /admin/bookings/:id/candidates', () => {
    const candidates = (id: string, query: Record<string, string> = {}) =>
      request(app)
        .get(`/api/v1/admin/bookings/${id}/candidates`)
        .query(query)
        .set('Authorization', admin.auth);

    it('lists the requested worker first, then free, online and rated workers in the area', async () => {
      await createBooking({
        workerId: w.inWard,
        status: 'ASSIGNED',
        scheduledAt: new Date(at.getTime() + HOUR_MS),
      });
      const booking = await createBooking({ requestedWorkerId: w.far });
      const res = await candidates(booking.id);
      expect(res.status).toBe(200);
      const rows = res.body.data as {
        id: string;
        isRequested: boolean;
        inArea: boolean;
        clashingBookingNos: string[];
        phone: string;
      }[];
      // far: requested but outside; inUnion: free and covers the ward; inWard: busy.
      expect(rows.map((c) => c.id)).toEqual([w.far, w.inUnion, w.inWard]);
      expect(rows[0]).toMatchObject({ isRequested: true, inArea: false });
      expect(rows[1]).toMatchObject({ isRequested: false, inArea: true, clashingBookingNos: [] });
      expect(rows[2]?.clashingBookingNos).toHaveLength(1);
      expect(rows[2]?.phone).toMatch(/^\+880/);
    });

    it('adds workers from other areas on request', async () => {
      const booking = await createBooking();
      const inArea = await candidates(booking.id);
      expect(inArea.body.data.map((c: { id: string }) => c.id)).not.toContain(w.far);
      const all = await candidates(booking.id, { includeOtherAreas: 'true' });
      expect(all.body.data.map((c: { id: string }) => c.id)).toContain(w.far);
      expect(all.body.data.at(-1).id).toBe(w.far);
    });

    it('returns 404 for an unknown booking and 403 to a customer', async () => {
      expect((await candidates(randomUUID())).status).toBe(404);
      const booking = await createBooking();
      const res = await request(app)
        .get(`/api/v1/admin/bookings/${booking.id}/candidates`)
        .set('Authorization', alice.auth);
      expect(res.status).toBe(403);
    });
  });
  describe('worker steps: accept, reject, start, complete', () => {
    const assigned = () =>
      createBooking({ workerId: w.inWard, status: 'ASSIGNED', assignedAt: new Date() });
    const before = () => `booking-before/${workerAccount.id}/${randomUUID()}`;
    const after = () => `booking-after/${workerAccount.id}/${randomUUID()}`;

    it('runs accept → start → complete with photos and the bill', async () => {
      const booking = await assigned();
      const accepted = await action(workerAccount.auth, `/bookings/${booking.id}/accept`);
      expect(accepted.status).toBe(200);
      expect(accepted.body.data).toMatchObject({ status: 'ACCEPTED', actions: ['START'] });
      expect(accepted.body.data.customer.phone).toMatch(/^\+880/);

      const started = await action(workerAccount.auth, `/bookings/${booking.id}/start`, {
        mediaKeys: [before()],
      });
      expect(started.status).toBe(200);
      expect(started.body.data.status).toBe('IN_PROGRESS');
      expect(started.body.data.startedAt).not.toBeNull();
      expect(started.body.data.media.map((m: { kind: string }) => m.kind)).toEqual(['BEFORE']);

      const done = await action(workerAccount.auth, `/bookings/${booking.id}/complete`, {
        finalAmount: 240_000,
        mediaKeys: [after(), after()],
        note: 'পাইপ বদলানো হয়েছে',
      });
      expect(done.status).toBe(200);
      expect(done.body.data).toMatchObject({ status: 'COMPLETED', finalAmount: 240_000 });
      expect(done.body.data.media).toHaveLength(3);
      expect(done.body.data.timeline.map((t: { toStatus: string }) => t.toStatus)).toEqual([
        'ACCEPTED',
        'IN_PROGRESS',
        'COMPLETED',
      ]);
      expect(done.body.data.timeline.at(-1).note).toBe('পাইপ বদলানো হয়েছে');
      // The customer may now confirm or dispute.
      const asCustomer = await request(app)
        .get(`/api/v1/bookings/${booking.id}`)
        .set('Authorization', alice.auth);
      expect(asCustomer.body.data.actions).toEqual(['CONFIRM', 'DISPUTE']);
    });

    it('rejects with a reason: back to PENDING and out of the worker list', async () => {
      const booking = await assigned();
      const res = await action(workerAccount.auth, `/bookings/${booking.id}/reject`, {
        reason: 'ওই দিন অন্য কাজ আছে',
      });
      expect(res.status).toBe(204);
      const row = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(row).toMatchObject({ status: 'PENDING', workerId: null, assignedAt: null });
      expect((await action(workerAccount.auth, `/bookings/${booking.id}/accept`)).status).toBe(404);
    });

    it('needs photos of the right kind from the worker, and the right order', async () => {
      const booking = await assigned();
      const early = await action(workerAccount.auth, `/bookings/${booking.id}/start`, {
        mediaKeys: [before()],
      });
      expect(early.status).toBe(409);
      expect((await action(workerAccount.auth, `/bookings/${booking.id}/accept`)).status).toBe(200);

      const none = await action(workerAccount.auth, `/bookings/${booking.id}/start`, {
        mediaKeys: [],
      });
      expect(none.status).toBe(400);
      const wrongKind = await action(workerAccount.auth, `/bookings/${booking.id}/start`, {
        mediaKeys: [after()],
      });
      expect(wrongKind.status).toBe(400);
      expect(wrongKind.body.error.details[0].path).toBe('body.mediaKeys.0');
      const notMine = await action(workerAccount.auth, `/bookings/${booking.id}/start`, {
        mediaKeys: [`booking-before/${alice.id}/${randomUUID()}`],
      });
      expect(notMine.status).toBe(400);

      const noBill = await action(workerAccount.auth, `/bookings/${booking.id}/complete`, {
        mediaKeys: [after()],
      });
      expect(noBill.status).toBe(400);
    });

    it("hides another worker's booking and stops a suspended worker", async () => {
      const others = await createBooking({ workerId: w.inUnion, status: 'ASSIGNED' });
      expect((await action(workerAccount.auth, `/bookings/${others.id}/accept`)).status).toBe(404);

      const booking = await assigned();
      await prisma.worker.update({ where: { id: w.inWard }, data: { status: 'SUSPENDED' } });
      const res = await action(workerAccount.auth, `/bookings/${booking.id}/accept`);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('WORKER_NOT_APPROVED');
    });

    it('returns 403 to a customer', async () => {
      const booking = await assigned();
      expect((await action(alice.auth, `/bookings/${booking.id}/accept`)).status).toBe(403);
    });
  });
  describe('customer answer: confirm, dispute, resolve', () => {
    const completed = () =>
      createBooking({
        workerId: w.inWard,
        status: 'COMPLETED',
        finalAmount: 240_000,
        completedAt: new Date(),
      });

    it('confirms: payment PAID, commission DUE at the default rate, one more job', async () => {
      const { defaultRateBps } = await loadCommissionSettings(prisma);
      const booking = await completed();
      const res = await action(alice.auth, `/bookings/${booking.id}/confirm`, {
        paymentMethod: 'BKASH',
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: 'CONFIRMED', actions: [] });
      expect(res.body.data.confirmedAt).not.toBeNull();

      const payment = await prisma.payment.findFirstOrThrow({ where: { bookingId: booking.id } });
      expect(payment).toMatchObject({
        amount: 240_000,
        method: 'BKASH',
        status: 'PAID',
        recordedById: alice.id,
      });
      const commission = await prisma.commission.findUniqueOrThrow({
        where: { bookingId: booking.id },
      });
      expect(commission).toMatchObject({
        workerId: w.inWard,
        rateBps: defaultRateBps,
        baseAmount: 240_000,
        amount: Math.round((240_000 * defaultRateBps) / 10_000),
        status: 'DUE',
      });
      const worker = await prisma.worker.findUniqueOrThrow({ where: { id: w.inWard } });
      expect(worker.totalJobs).toBe(1);
      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'COMMISSION_CREATED' },
      });
      expect(log).toMatchObject({ actorId: alice.id, entityId: commission.id });

      const again = await action(alice.auth, `/bookings/${booking.id}/confirm`, {
        paymentMethod: 'CASH',
      });
      expect(again.status).toBe(409);
      expect(await prisma.payment.count({ where: { bookingId: booking.id } })).toBe(1);
    });

    it("uses the skill's own rate, and the admin may confirm for the customer", async () => {
      await prisma.skill.update({ where: { id: skillId }, data: { commissionRateBps: 1500 } });
      try {
        const booking = await completed();
        const res = await action(admin.auth, `/bookings/${booking.id}/confirm`, {
          paymentMethod: 'CASH',
        });
        expect(res.status).toBe(200);
        const commission = await prisma.commission.findUniqueOrThrow({
          where: { bookingId: booking.id },
        });
        expect(commission).toMatchObject({ rateBps: 1500, amount: 36_000 });
        expect(
          await prisma.auditLog.count({ where: { action: 'BOOKING_CONFIRM', actorId: admin.id } }),
        ).toBe(1);
      } finally {
        await prisma.skill.update({ where: { id: skillId }, data: { commissionRateBps: null } });
      }
    });

    it('disputes with a reason, then the admin resolves it with payment and commission', async () => {
      const booking = await completed();
      expect((await action(alice.auth, `/bookings/${booking.id}/dispute`, {})).status).toBe(400);
      const disputed = await action(alice.auth, `/bookings/${booking.id}/dispute`, {
        reason: 'পানি এখনো পড়ছে',
      });
      expect(disputed.status).toBe(200);
      expect(disputed.body.data.status).toBe('DISPUTED');
      expect(disputed.body.data.timeline.at(-1).note).toBe('পানি এখনো পড়ছে');
      expect(await prisma.commission.count()).toBe(0);

      const confirm = await action(alice.auth, `/bookings/${booking.id}/confirm`, {
        paymentMethod: 'CASH',
      });
      expect(confirm.status).toBe(409);

      const noNote = await action(admin.auth, `/admin/bookings/${booking.id}/resolve`, {
        paymentMethod: 'CASH',
      });
      expect(noNote.status).toBe(400);
      const resolved = await action(admin.auth, `/admin/bookings/${booking.id}/resolve`, {
        note: 'মিস্ত্রী আবার গিয়ে ঠিক করেছেন',
        paymentMethod: 'NAGAD',
      });
      expect(resolved.status).toBe(200);
      expect(resolved.body.data.status).toBe('CONFIRMED');
      expect(await prisma.commission.count({ where: { bookingId: booking.id } })).toBe(1);
      expect(
        (await prisma.payment.findFirstOrThrow({ where: { bookingId: booking.id } })).method,
      ).toBe('NAGAD');
    });

    it('refuses a worker, another customer and a bank transfer', async () => {
      const booking = await completed();
      const body = { paymentMethod: 'CASH' };
      expect(
        (await action(workerAccount.auth, `/bookings/${booking.id}/confirm`, body)).status,
      ).toBe(403);
      expect((await action(bob.auth, `/bookings/${booking.id}/confirm`, body)).status).toBe(404);
      const bank = await action(alice.auth, `/bookings/${booking.id}/confirm`, {
        paymentMethod: 'BANK_TRANSFER',
      });
      expect(bank.status).toBe(400);
      expect(
        (
          await action(alice.auth, `/admin/bookings/${booking.id}/resolve`, {
            note: 'x',
            paymentMethod: 'CASH',
          })
        ).status,
      ).toBe(403);
    });
  });
});
