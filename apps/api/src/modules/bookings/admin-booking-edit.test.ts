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
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR_MS);

type TestRole = 'CUSTOMER' | 'WORKER' | 'ADMIN' | 'MANAGER';

describe.skipIf(!testDatabaseUrl)('staff take, edit and move bookings (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  let otherAreaId: number;
  let manager: { id: string; auth: string };
  let customer: { id: string; auth: string };
  let workerId: string;
  let counter = 0;

  async function createUser(role: TestRole) {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+88017000083${String(counter).padStart(2, '0')}`;
    const user = await prisma.user.create({ data: { phone, name: `নাম ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createBooking(extra: Partial<Prisma.BookingUncheckedCreateInput> = {}) {
    counter += 1;
    return prisma.booking.create({
      data: {
        bookingNo: `E${TAG.slice(0, 2)}-${String(counter).padStart(6, '0')}`,
        customerId: customer.id,
        skillId,
        areaId,
        address: 'পরীক্ষার ঠিকানা',
        description: 'পরীক্ষার কাজের বিবরণ',
        scheduledAt: inHours(24),
        ...extra,
      },
    });
  }

  const send = (method: 'post' | 'patch', path: string, auth: string, body: object = {}) =>
    request(app)[method](`/api/v1/admin/bookings${path}`).set('Authorization', auth).send(body);

  const newBooking = (extra: object = {}) => ({
    customerId: customer.id,
    skillId,
    areaId,
    address: 'বাড়ি ৭, পরীক্ষার রাস্তা',
    description: 'রান্নাঘরের কল থেকে পানি পড়ে',
    scheduledAt: inHours(0.2).toISOString(),
    ...extra,
  });

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({ data: { slug: `be-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `ক ${TAG}`, type: 'UNION' } })).id;
    otherAreaId = (await prisma.area.create({ data: { nameBn: `খ ${TAG}`, type: 'UNION' } })).id;
    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.deleteMany({ where: { id: { in: [areaId, otherAreaId] } } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    counter = 0;
    manager = await createUser('MANAGER');
    customer = await createUser('CUSTOMER');
    const worker = await createUser('WORKER');
    workerId = (
      await prisma.worker.create({
        data: {
          userId: worker.id,
          nidNumberEnc: 'v1.not.a.real',
          nidNumberHash: randomBytes(32).toString('hex'),
          nidFrontKey: `nid/${worker.id}/${randomUUID()}`,
          nidBackKey: `nid/${worker.id}/${randomUUID()}`,
          status: 'APPROVED',
          skills: { create: [{ skillId }] },
          areas: { create: [{ areaId }] },
        },
      })
    ).id;
  });

  describe('POST /admin/bookings', () => {
    it('books for a customer, even for the next few minutes', async () => {
      const res = await send('post', '', manager.auth, newBooking());
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        status: 'PENDING',
        customer: { id: customer.id },
        actions: ['ASSIGN', 'CANCEL'],
      });
      const mine = await request(app).get('/api/v1/bookings').set('Authorization', customer.auth);
      expect(mine.body.data.map((row: { id: string }) => row.id)).toEqual([res.body.data.id]);
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'BOOKING_CREATED' } });
      expect(log).toMatchObject({ actorId: manager.id, entityId: res.body.data.id });
    });

    it('refuses the past, a blocked customer, a staff account and a customer as caller', async () => {
      const past = await send(
        'post',
        '',
        manager.auth,
        newBooking({ scheduledAt: inHours(-2).toISOString() }),
      );
      expect(past.body.error.details[0].path).toBe('body.scheduledAt');
      expect(past.status).toBe(400);
      const staff = await send('post', '', manager.auth, newBooking({ customerId: manager.id }));
      expect(staff.body.error.details[0].path).toBe('body.customerId');
      await prisma.user.update({ where: { id: customer.id }, data: { status: 'BLOCKED' } });
      expect((await send('post', '', manager.auth, newBooking())).status).toBe(400);
      const other = await createUser('CUSTOMER');
      expect((await send('post', '', other.auth, newBooking())).status).toBe(403);
    });
  });

  describe('PATCH /admin/bookings/:id', () => {
    it('corrects the place and time, with a timeline note and an audit row', async () => {
      const booking = await createBooking({ workerId, status: 'ACCEPTED' });
      const scheduledAt = inHours(30).toISOString();
      const res = await send('patch', `/${booking.id}`, manager.auth, {
        areaId: otherAreaId,
        address: 'নতুন ঠিকানা, পরীক্ষা',
        scheduledAt,
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        status: 'ACCEPTED',
        address: 'নতুন ঠিকানা, পরীক্ষা',
        area: { id: otherAreaId },
        scheduledAt,
      });
      expect(res.body.data.timeline.at(-1)).toMatchObject({
        fromStatus: 'ACCEPTED',
        toStatus: 'ACCEPTED',
        note: 'অফিস থেকে বদলানো হয়েছে: সময়, এলাকা, ঠিকানা',
      });
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'BOOKING_UPDATED' } });
      expect(log.before).toMatchObject({ address: 'পরীক্ষার ঠিকানা' });

      // The same values again change nothing.
      await send('patch', `/${booking.id}`, manager.auth, { areaId: otherAreaId });
      expect(await prisma.auditLog.count({ where: { action: 'BOOKING_UPDATED' } })).toBe(1);
    });

    it("refuses a time that clashes with the worker's other job", async () => {
      const booking = await createBooking({ workerId, status: 'ASSIGNED' });
      const busy = await createBooking({ workerId, status: 'ACCEPTED', scheduledAt: inHours(50) });
      const res = await send('patch', `/${booking.id}`, manager.auth, {
        scheduledAt: inHours(51).toISOString(),
      });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('WORKER_SCHEDULE_CLASH');
      expect(res.body.error.details[0].message).toBe(busy.bookingNo);
    });

    it('changes the bill only between complete and confirm', async () => {
      const done = await createBooking({ workerId, status: 'COMPLETED', finalAmount: 100_000 });
      const res = await send('patch', `/${done.id}`, manager.auth, { finalAmount: 80_000 });
      expect(res.body.data.finalAmount).toBe(80_000);

      const early = await createBooking();
      const closed = await createBooking({ workerId, status: 'CONFIRMED', finalAmount: 100_000 });
      for (const id of [early.id, closed.id]) {
        const refused = await send('patch', `/${id}`, manager.auth, { finalAmount: 80_000 });
        expect(refused.status).toBe(409);
      }
      const address = 'বন্ধ কাজের ঠিকানা';
      expect((await send('patch', `/${closed.id}`, manager.auth, { address })).status).toBe(409);
    });

    it('is 400 without a change, 403 for a customer and 404 for an unknown booking', async () => {
      const booking = await createBooking();
      expect((await send('patch', `/${booking.id}`, manager.auth)).status).toBe(400);
      const body = { address: 'নতুন ঠিকানা, পরীক্ষা' };
      expect((await send('patch', `/${booking.id}`, customer.auth, body)).status).toBe(403);
      expect((await send('patch', `/${randomUUID()}`, manager.auth, body)).status).toBe(404);
    });
  });

  describe("the worker's steps, taken by the staff", () => {
    it('accepts, starts and completes without photos', async () => {
      const booking = await createBooking({ workerId, status: 'ASSIGNED' });
      const accepted = await send('post', `/${booking.id}/accept`, manager.auth);
      expect(accepted.body.data.status).toBe('ACCEPTED');
      const started = await send('post', `/${booking.id}/start`, manager.auth);
      expect(started.body.data.status).toBe('IN_PROGRESS');
      expect((await send('post', `/${booking.id}/complete`, manager.auth)).status).toBe(400);
      const done = await send('post', `/${booking.id}/complete`, manager.auth, {
        finalAmount: 120_000,
      });
      expect(done.body.data).toMatchObject({
        status: 'COMPLETED',
        finalAmount: 120_000,
        media: [],
      });
      const actions = await prisma.auditLog.findMany({ select: { action: true } });
      expect(actions.map((row) => row.action).sort()).toEqual([
        'BOOKING_ACCEPT',
        'BOOKING_COMPLETE',
        'BOOKING_START',
      ]);
    });

    it('stops for a suspended worker, and refuses a customer', async () => {
      const booking = await createBooking({ workerId, status: 'ASSIGNED' });
      expect((await send('post', `/${booking.id}/accept`, customer.auth)).status).toBe(403);
      await prisma.worker.update({ where: { id: workerId }, data: { status: 'SUSPENDED' } });
      const res = await send('post', `/${booking.id}/accept`, manager.auth);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('WORKER_NOT_APPROVED');
    });
  });
});
