import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.ts';
import { createNidCrypto } from '../../lib/nid-crypto.ts';
import { createStorage } from '../../lib/storage.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

import { formatWorkerCode } from './admin-workers.service.ts';

// Made-up numbers only (AGENTS.md hard rule 3).
const NID = '1234567890';
const nid = createNidCrypto({ encryptionKey: randomBytes(32), hashKey: randomBytes(32) });

describe('formatWorkerCode', () => {
  it('pads to three digits and grows past 999', () => {
    expect(formatWorkerCode(1)).toBe('M247-001');
    expect(formatWorkerCode(42)).toBe('M247-042');
    expect(formatWorkerCode(1000)).toBe('M247-1000');
  });
});

describe.skipIf(!testDatabaseUrl)('admin workers (integration, TEST_DATABASE_URL)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let counterBefore: number | null;
  let admin: { id: string; auth: string };
  let customerAuth: string;
  let phoneCounter = 0;

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN', name = 'রহিম মিয়া') {
    phoneCounter += 1;
    const user = await prisma.user.create({
      data: { phone: `+88017000004${String(phoneCounter).padStart(2, '0')}`, name, role },
    });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, phone: user.phone, auth: `Bearer ${token}` };
  }

  async function createPendingWorker(name = 'করিম উদ্দিন') {
    const user = await createUser('WORKER', name);
    const worker = await prisma.worker.create({
      data: {
        userId: user.id,
        nidNumberEnc: nid.encrypt(NID),
        nidNumberHash: randomBytes(32).toString('hex'),
        nidFrontKey: `nid/${user.id}/${randomUUID()}`,
        nidBackKey: `nid/${user.id}/${randomUUID()}`,
      },
    });
    return { id: worker.id, userId: user.id, phone: user.phone };
  }

  const post = (workerId: string, action: string, body?: object) => {
    const req = request(app)
      .post(`/api/v1/admin/workers/${workerId}/${action}`)
      .set('Authorization', admin.auth);
    return body ? req.send(body) : req;
  };

  beforeAll(async () => {
    prisma = createTestPrisma();
    const counter = await prisma.counter.findUnique({ where: { name: 'worker_code' } });
    counterBefore = counter?.value ?? null;
    app = createApp({
      env: testEnv,
      logger: testLogger,
      prisma,
      storage: createStorage({
        cloudName: 'demo-cloud',
        apiKey: '1',
        apiSecret: 'test-secret',
        folder: 'mistri-test',
      }),
      nid,
    });
  });

  afterAll(async () => {
    await resetAuthTables(prisma);
    // Leave the shared test database's counter as we found it.
    if (counterBefore === null) {
      await prisma.counter.deleteMany({ where: { name: 'worker_code' } });
    } else {
      await prisma.counter.update({
        where: { name: 'worker_code' },
        data: { value: counterBefore },
      });
    }
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    await prisma.counter.upsert({
      where: { name: 'worker_code' },
      update: { value: 41 },
      create: { name: 'worker_code', value: 41 },
    });
    admin = await createUser('ADMIN', 'অ্যাডমিন');
    customerAuth = (await createUser('CUSTOMER')).auth;
  });

  describe('GET /admin/workers', () => {
    it('lists by status and searches name, phone and code, with the phone shown', async () => {
      const karim = await createPendingWorker('করিম উদ্দিন');
      const jamal = await createPendingWorker('জামাল হোসেন');
      expect((await post(jamal.id, 'approve')).status).toBe(200);

      const list = (query: Record<string, string | number>) =>
        request(app).get('/api/v1/admin/workers').query(query).set('Authorization', admin.auth);

      const pending = await list({ status: 'PENDING_VERIFICATION' });
      expect(pending.status).toBe(200);
      expect(pending.body.data.map((w: { id: string }) => w.id)).toEqual([karim.id]);
      expect(pending.body.data[0].phone).toBe(karim.phone);
      expect(JSON.stringify(pending.body)).not.toContain(NID);

      expect((await list({ q: 'জামাল' })).body.data[0].id).toBe(jamal.id);
      expect((await list({ q: karim.phone.slice(-6) })).body.data[0].id).toBe(karim.id);
      expect((await list({ q: 'M247-042' })).body.data[0].id).toBe(jamal.id);

      const first = await list({ limit: 1 });
      expect(first.body.data[0].id).toBe(jamal.id);
      const second = await list({ limit: 1, cursor: first.body.meta.nextCursor });
      expect(second.body.data[0].id).toBe(karim.id);
      expect(second.body.meta.nextCursor).toBeNull();
    });

    it('returns 403 to a customer and 401 without a token', async () => {
      const res = await request(app)
        .get('/api/v1/admin/workers')
        .set('Authorization', customerAuth);
      expect(res.status).toBe(403);
      expect((await request(app).get('/api/v1/admin/workers')).status).toBe(401);
    });

    it('returns one worker, 404 for an unknown id', async () => {
      const worker = await createPendingWorker();
      const res = await request(app)
        .get(`/api/v1/admin/workers/${worker.id}`)
        .set('Authorization', admin.auth);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: worker.id, status: 'PENDING_VERIFICATION' });
      const missing = await request(app)
        .get(`/api/v1/admin/workers/${randomUUID()}`)
        .set('Authorization', admin.auth);
      expect(missing.status).toBe(404);
    });
  });

  describe('status changes', () => {
    it('approves with the next worker code and an audit log, once', async () => {
      const worker = await createPendingWorker();
      const res = await post(worker.id, 'approve');
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        status: 'APPROVED',
        workerCode: 'M247-042',
        approvedById: admin.id,
      });
      expect(res.body.data.approvedAt).not.toBeNull();
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'WORKER_APPROVE' } });
      expect(log).toMatchObject({ actorId: admin.id, entityId: worker.id });

      const again = await post(worker.id, 'approve');
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('CONFLICT');
    });

    it('gives two workers approved at once different codes', async () => {
      const a = await createPendingWorker();
      const b = await createPendingWorker();
      const [ra, rb] = await Promise.all([post(a.id, 'approve'), post(b.id, 'approve')]);
      expect([ra.status, rb.status]).toEqual([200, 200]);
      expect([ra.body.data.workerCode, rb.body.data.workerCode].sort()).toEqual([
        'M247-042',
        'M247-043',
      ]);
    });

    it('rejects with a reason, and needs one', async () => {
      const worker = await createPendingWorker();
      const noReason = await post(worker.id, 'reject', {});
      expect(noReason.status).toBe(400);
      expect(noReason.body.error.details[0].path).toBe('body.reason');

      const res = await post(worker.id, 'reject', { reason: 'NID-র ছবি ঝাপসা' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'NID-র ছবি ঝাপসা',
        workerCode: null,
      });
    });

    it('suspends (offline) and reinstates with the same code', async () => {
      const worker = await createPendingWorker();
      expect((await post(worker.id, 'approve')).status).toBe(200);
      await prisma.worker.update({ where: { id: worker.id }, data: { availability: 'ONLINE' } });

      const suspended = await post(worker.id, 'suspend', { reason: 'কমিশন বকেয়া' });
      expect(suspended.body.data).toMatchObject({ status: 'SUSPENDED', availability: 'OFFLINE' });
      expect((await post(worker.id, 'approve')).status).toBe(409);

      const back = await post(worker.id, 'reinstate');
      expect(back.body.data).toMatchObject({ status: 'APPROVED', workerCode: 'M247-042' });
      expect(
        (await prisma.counter.findUniqueOrThrow({ where: { name: 'worker_code' } })).value,
      ).toBe(42);
    });

    it('blocks the worker and the login until an admin unblocks', async () => {
      const worker = await createPendingWorker();
      await prisma.refreshToken.create({
        data: {
          userId: worker.userId,
          familyId: randomUUID(),
          tokenHash: randomBytes(32).toString('hex'),
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      const res = await post(worker.id, 'block', { reason: 'ভুয়া তথ্য' });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('BLOCKED');
      const user = await prisma.user.findUniqueOrThrow({ where: { id: worker.userId } });
      expect(user.status).toBe('BLOCKED');
      expect(
        await prisma.refreshToken.count({ where: { userId: worker.userId, revokedAt: null } }),
      ).toBe(0);
      expect((await post(worker.id, 'reinstate')).status).toBe(409);
      expect((await post(worker.id, 'block', { reason: 'আবার' })).status).toBe(409);

      const open = await post(worker.id, 'unblock');
      expect(open.status).toBe(200);
      expect(open.body.data.status).toBe('PENDING_VERIFICATION');
      const reopened = await prisma.user.findUniqueOrThrow({ where: { id: worker.userId } });
      expect(reopened.status).toBe('ACTIVE');
    });

    it('returns 403 to a customer', async () => {
      const worker = await createPendingWorker();
      const res = await request(app)
        .post(`/api/v1/admin/workers/${worker.id}/approve`)
        .set('Authorization', customerAuth);
      expect(res.status).toBe(403);
    });
  });

  describe('GET /admin/workers/:id/nid', () => {
    it('returns the number and 5-minute links, audit logged without the number', async () => {
      const worker = await createPendingWorker();
      const before = Date.now();
      const res = await request(app)
        .get(`/api/v1/admin/workers/${worker.id}/nid`)
        .set('Authorization', admin.auth);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.data.nidNumber).toBe(NID);
      expect(res.body.data.frontUrl).toMatch(/^https:\/\/api\.cloudinary\.com\//);
      expect(res.body.data.backUrl).not.toBe(res.body.data.frontUrl);
      const ttl = Date.parse(res.body.data.expiresAt) - before;
      expect(ttl).toBeGreaterThan(4 * 60_000);
      expect(ttl).toBeLessThanOrEqual(5 * 60_000 + 1_000);

      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'WORKER_NID_VIEWED' },
      });
      expect(log).toMatchObject({ actorId: admin.id, entityId: worker.id });
      expect(JSON.stringify(log)).not.toContain(NID);
    });

    it('returns 404 for an unknown worker and 403 to a customer', async () => {
      const missing = await request(app)
        .get(`/api/v1/admin/workers/${randomUUID()}/nid`)
        .set('Authorization', admin.auth);
      expect(missing.status).toBe(404);
      const worker = await createPendingWorker();
      const customer = await request(app)
        .get(`/api/v1/admin/workers/${worker.id}/nid`)
        .set('Authorization', customerAuth);
      expect(customer.status).toBe(403);
    });
  });
});
