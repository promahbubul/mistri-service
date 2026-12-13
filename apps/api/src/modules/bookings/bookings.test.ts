import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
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

describe.skipIf(!testDatabaseUrl)('bookings: create, list, detail (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let counterBefore: number | null;
  let skillId: number;
  let otherSkillId: number;
  let unionId: number;
  let wardId: number;
  type Account = { id: string; phone: string; auth: string };
  let alice: Account;
  let bob: Account;
  let admin: Account;
  let workerUser: Account;
  let workerId: string;
  let pendingWorkerId: string;
  let phoneCounter = 0;

  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async (_id, { resourceType }) =>
      resourceType === 'image' ? { bytes: 100_000, format: 'jpg' } : null,
    ),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN', name: string) {
    phoneCounter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+88017000005${String(phoneCounter).padStart(2, '0')}`;
    const user = await prisma.user.create({ data: { phone, name, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, phone, auth: `Bearer ${token}` };
  }

  async function createWorker(userId: string, status: 'APPROVED' | 'PENDING_VERIFICATION') {
    const worker = await prisma.worker.create({
      data: {
        userId,
        workerCode: status === 'APPROVED' ? `T${TAG.slice(0, 6)}` : null,
        nidNumberEnc: 'v1.not.a.real',
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${userId}/${randomUUID()}`,
        nidBackKey: `nid/${userId}/${randomUUID()}`,
        status,
        skills: { create: [{ skillId }] },
      },
    });
    return worker.id;
  }

  const photo = (userId: string) => `booking-request/${userId}/${randomUUID()}`;

  function bookingBody(extra: Record<string, unknown> = {}) {
    return {
      skillId,
      areaId: wardId,
      address: 'বাসা ১২, ফুলবাড়িয়া বাজার রোড',
      location: { lat: 24.6312, lng: 90.2731 },
      description: 'রান্নাঘরের পাইপ দিয়ে পানি পড়ছে',
      scheduledAt: new Date(Date.now() + 3 * HOUR_MS).toISOString(),
      ...extra,
    };
  }

  const create = (auth: string, body: object) =>
    request(app).post('/api/v1/bookings').set('Authorization', auth).send(body);

  beforeAll(async () => {
    prisma = createTestPrisma();
    const counter = await prisma.counter.findUnique({ where: { name: 'booking_no' } });
    counterBefore = counter?.value ?? null;
    skillId = (
      await prisma.skill.create({
        data: { slug: `test-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'Plumber' },
      })
    ).id;
    otherSkillId = (
      await prisma.skill.create({
        data: { slug: `off-${TAG}`, nameBn: 'বন্ধ', nameEn: 'Off', isActive: false },
      })
    ).id;
    unionId = (await prisma.area.create({ data: { nameBn: `ইউনিয়ন ${TAG}`, type: 'UNION' } })).id;
    wardId = (
      await prisma.area.create({
        data: { nameBn: `ওয়ার্ড ${TAG}`, type: 'WARD', parentId: unionId },
      })
    ).id;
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
    await prisma.skill.deleteMany({ where: { id: { in: [skillId, otherSkillId] } } });
    await prisma.area.delete({ where: { id: wardId } });
    await prisma.area.delete({ where: { id: unionId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // A fresh app per test: the per-IP booking rate limit lives in memory.
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage(
        { cloudName: 'demo-cloud', apiKey: '1', apiSecret: 'test-secret', folder: 'mistri-test' },
        cloudinaryAdmin,
      ),
    });
    await resetAuthTables(prisma);
    await prisma.counter.upsert({
      where: { name: 'booking_no' },
      update: { value: 122 },
      create: { name: 'booking_no', value: 122 },
    });
    alice = await createUser('CUSTOMER', 'আলিয়া বেগম');
    bob = await createUser('CUSTOMER', 'বকুল মিয়া');
    admin = await createUser('ADMIN', 'অ্যাডমিন');
    workerUser = await createUser('WORKER', 'করিম উদ্দিন');
    workerId = await createWorker(workerUser.id, 'APPROVED');
    const pendingUser = await createUser('WORKER', 'অপেক্ষায়');
    pendingWorkerId = await createWorker(pendingUser.id, 'PENDING_VERIFICATION');
  });

  describe('POST /bookings', () => {
    it('creates a PENDING booking with the next number, photo and first timeline entry', async () => {
      const key = photo(alice.id);
      const res = await create(alice.auth, bookingBody({ mediaKeys: [key] }));
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        status: 'PENDING',
        skill: { id: skillId },
        area: { id: wardId },
        location: { lat: 24.6312, lng: 90.2731 },
        customer: { id: alice.id, name: 'আলিয়া বেগম', phone: null },
        worker: null,
        requestedWorker: null,
        media: [{ kind: 'REQUEST' }],
        timeline: [
          { fromStatus: null, toStatus: 'PENDING', changedBy: { id: alice.id, role: 'CUSTOMER' } },
        ],
      });
      expect(res.body.data.bookingNo).toMatch(/^B\d{2}-000123$/);
      expect(res.body.data.media[0].url).toMatch(/^https:\/\/api\.cloudinary\.com\//);
      expect(res.body.data.actions).toContain('CANCEL');
    });

    it('takes a requested worker only if approved with that skill', async () => {
      const ok = await create(alice.auth, bookingBody({ requestedWorkerId: workerId }));
      expect(ok.status).toBe(201);
      expect(ok.body.data.requestedWorker).toMatchObject({ id: workerId, phone: null });

      const pending = await create(alice.auth, bookingBody({ requestedWorkerId: pendingWorkerId }));
      expect(pending.status).toBe(400);
      expect(pending.body.error.details[0].path).toBe('body.requestedWorkerId');
    });

    it('refuses a bad time, a hidden skill and a photo of another user', async () => {
      const soon = await create(
        alice.auth,
        bookingBody({ scheduledAt: new Date(Date.now() + 10 * 60_000).toISOString() }),
      );
      expect(soon.status).toBe(400);
      expect(soon.body.error.details[0].path).toBe('body.scheduledAt');

      const skill = await create(alice.auth, bookingBody({ skillId: otherSkillId }));
      expect(skill.body.error.details[0].path).toBe('body.skillId');

      const stolen = await create(alice.auth, bookingBody({ mediaKeys: [photo(bob.id)] }));
      expect(stolen.status).toBe(400);
      expect(stolen.body.error.details[0].path).toBe('body.mediaKeys.0');
      expect(await prisma.booking.count()).toBe(0);
    });

    it('returns 403 to a worker or admin and 401 without a token', async () => {
      expect((await create(workerUser.auth, bookingBody())).status).toBe(403);
      expect((await create(admin.auth, bookingBody())).status).toBe(403);
      expect((await request(app).post('/api/v1/bookings').send(bookingBody())).status).toBe(401);
    });
  });

  describe('GET /bookings and /bookings/:id', () => {
    let aliceBooking: string;
    let assigned: string;
    let bobBooking: string;

    beforeEach(async () => {
      aliceBooking = (await create(alice.auth, bookingBody())).body.data.id;
      assigned = (await create(alice.auth, bookingBody())).body.data.id;
      bobBooking = (await create(bob.auth, bookingBody({ areaId: unionId }))).body.data.id;
      await prisma.booking.update({
        where: { id: assigned },
        data: { workerId, status: 'ACCEPTED', assignedAt: new Date(), acceptedAt: new Date() },
      });
    });

    const list = (auth: string, query: Record<string, string | number> = {}) =>
      request(app).get('/api/v1/bookings').query(query).set('Authorization', auth);
    const ids = (res: request.Response) => res.body.data.map((b: { id: string }) => b.id);

    it('shows a customer only their own bookings, newest first, with paging', async () => {
      expect(ids(await list(alice.auth))).toEqual([assigned, aliceBooking]);
      expect(ids(await list(bob.auth))).toEqual([bobBooking]);
      expect(ids(await list(alice.auth, { status: 'ACCEPTED' }))).toEqual([assigned]);
      expect(ids(await list(alice.auth, { scope: 'past' }))).toEqual([]);

      const first = await list(alice.auth, { limit: 1 });
      const second = await list(alice.auth, { limit: 1, cursor: first.body.meta.nextCursor });
      expect([...ids(first), ...ids(second)]).toEqual([assigned, aliceBooking]);
      expect(second.body.meta.nextCursor).toBeNull();
    });

    it('shows a worker only the bookings assigned to them, with contacts once accepted', async () => {
      const res = await list(workerUser.auth);
      expect(ids(res)).toEqual([assigned]);
      expect(res.body.data[0].worker.phone).toBe(workerUser.phone);

      const detail = await request(app)
        .get(`/api/v1/bookings/${assigned}`)
        .set('Authorization', workerUser.auth);
      expect(detail.status).toBe(200);
      expect(detail.body.data.customer.phone).toBe(alice.phone);
      expect(detail.body.data.actions).toContain('START');

      const other = await request(app)
        .get(`/api/v1/bookings/${aliceBooking}`)
        .set('Authorization', workerUser.auth);
      expect(other.status).toBe(404);
    });

    it("returns 404 for another customer's booking, and an admin sees any with phones", async () => {
      const res = await request(app)
        .get(`/api/v1/bookings/${aliceBooking}`)
        .set('Authorization', bob.auth);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('BOOKING_NOT_FOUND');

      const asAdmin = await request(app)
        .get(`/api/v1/bookings/${aliceBooking}`)
        .set('Authorization', admin.auth);
      expect(asAdmin.status).toBe(200);
      expect(asAdmin.body.data.customer.phone).toBe(alice.phone);
      expect(asAdmin.body.data.actions).toContain('ASSIGN');
    });

    describe('GET /admin/bookings', () => {
      const adminList = (query: Record<string, string | number> = {}) =>
        request(app).get('/api/v1/admin/bookings').query(query).set('Authorization', admin.auth);

      it('lists every booking and filters by status, area, worker, number and phone', async () => {
        expect(ids(await adminList())).toEqual([bobBooking, assigned, aliceBooking]);
        expect(ids(await adminList({ status: 'PENDING' }))).toEqual([bobBooking, aliceBooking]);
        // The union includes its ward; the ward alone does not include the union.
        expect(ids(await adminList({ area: unionId }))).toHaveLength(3);
        expect(ids(await adminList({ area: wardId }))).toEqual([assigned, aliceBooking]);
        expect(ids(await adminList({ workerId }))).toEqual([assigned]);
        expect(ids(await adminList({ q: bob.phone.slice(-6) }))).toEqual([bobBooking]);

        const one = await prisma.booking.findUniqueOrThrow({ where: { id: bobBooking } });
        expect(ids(await adminList({ q: one.bookingNo.toLowerCase() }))).toEqual([bobBooking]);
      });

      it('returns 403 to a customer', async () => {
        const res = await request(app)
          .get('/api/v1/admin/bookings')
          .set('Authorization', alice.auth);
        expect(res.status).toBe(403);
      });
    });
  });
});
