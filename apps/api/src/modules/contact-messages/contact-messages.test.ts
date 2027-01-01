import { randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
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

describe.skipIf(!testDatabaseUrl)('contact messages (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  type Account = { id: string; auth: string };
  let admin: Account;
  let manager: Account;
  let customer: Account;
  let counter = 0;
  let ipCounter = 0;

  async function createUser(role: 'CUSTOMER' | 'ADMIN' | 'MANAGER') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700007${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `যোগাযোগ ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  const body = (extra: Record<string, unknown> = {}) => ({
    name: 'রহিম উদ্দিন',
    phone: '01700007999',
    area: 'ফুলবাড়ীয়া, ময়মনসিংহ',
    topic: 'PRODUCT',
    message: 'সিমেন্টের দাম আর ডেলিভারির খরচ জানতে চাই।',
    ...extra,
  });

  /** Each call comes from its own address, so the per-IP limit never leaks between tests. */
  const newIp = () => {
    ipCounter += 1;
    return `203.0.113.${ipCounter}`;
  };

  const send = (payload: Record<string, unknown>, ip = newIp()) =>
    request(app).post('/api/v1/contact-messages').set('X-Forwarded-For', ip).send(payload);

  beforeAll(() => {
    prisma = createTestPrisma();
    app = createApp({ env: testEnv, logger: testLogger, prisma });
  });

  afterAll(async () => {
    await prisma.contactMessage.deleteMany();
    await resetAuthTables(prisma);
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.contactMessage.deleteMany();
    await resetAuthTables(prisma);
    admin = await createUser('ADMIN');
    manager = await createUser('MANAGER');
    customer = await createUser('CUSTOMER');
  });

  describe('POST /contact-messages', () => {
    it('saves a message without a login and returns only a receipt', async () => {
      const res = await send(body());
      expect(res.status).toBe(201);
      expect(Object.keys(res.body.data).sort()).toEqual(['createdAt', 'id']);
      const row = await prisma.contactMessage.findUniqueOrThrow({
        where: { id: res.body.data.id },
      });
      expect(row).toMatchObject({
        name: 'রহিম উদ্দিন',
        phone: '+8801700007999',
        topic: 'PRODUCT',
        status: 'NEW',
        handledById: null,
      });
    });

    it('rejects a bad phone, a short message and unknown fields with 400', async () => {
      const res = await send(body({ phone: '12345', message: 'ছোট', extra: 1 }));
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      const paths = res.body.error.details.map((d: { path: string }) => d.path);
      expect(paths).toEqual(expect.arrayContaining(['body.phone', 'body.message']));
      expect(await prisma.contactMessage.count()).toBe(0);
    });

    it('allows 5 messages an hour from one address, then 429', async () => {
      const ip = newIp();
      for (let i = 0; i < 5; i += 1) {
        expect((await send(body(), ip)).status).toBe(201);
      }
      const res = await send(body(), ip);
      expect(res.status).toBe(429);
      expect(res.body.error.code).toBe('RATE_LIMITED');
      expect((await send(body())).status).toBe(201);
    });
  });

  describe('/admin/contact-messages', () => {
    it('lists newest first with filters and cursor paging (staff)', async () => {
      await send(body({ topic: 'PRODUCT', name: 'প্রথম' }));
      await send(body({ topic: 'SHOP_PARTNER', name: 'দ্বিতীয়' }));
      await send(body({ topic: 'PRODUCT', name: 'তৃতীয়' }));

      const page1 = await request(app)
        .get('/api/v1/admin/contact-messages?limit=2')
        .set('Authorization', manager.auth);
      expect(page1.status).toBe(200);
      expect(page1.body.data.map((m: { name: string }) => m.name)).toEqual(['তৃতীয়', 'দ্বিতীয়']);
      expect(page1.body.meta.nextCursor).toEqual(expect.any(String));

      const page2 = await request(app)
        .get(`/api/v1/admin/contact-messages?limit=2&cursor=${page1.body.meta.nextCursor}`)
        .set('Authorization', manager.auth);
      expect(page2.body.data.map((m: { name: string }) => m.name)).toEqual(['প্রথম']);
      expect(page2.body.meta.nextCursor).toBeNull();

      const products = await request(app)
        .get('/api/v1/admin/contact-messages?topic=PRODUCT')
        .set('Authorization', admin.auth);
      expect(products.body.data).toHaveLength(2);
    });

    it('marks a message done with who and when, audits it, and clears it when reopened', async () => {
      const { id } = (await send(body())).body.data;
      const done = await request(app)
        .patch(`/api/v1/admin/contact-messages/${id}`)
        .set('Authorization', manager.auth)
        .send({ status: 'DONE' });
      expect(done.status).toBe(200);
      expect(done.body.data).toMatchObject({
        status: 'DONE',
        handledBy: { id: manager.id, name: expect.any(String) },
        handledAt: expect.any(String),
      });
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'CONTACT_MESSAGE_UPDATED', entityId: id },
      });
      expect(audit).toMatchObject({
        actorId: manager.id,
        entity: 'ContactMessage',
        before: { status: 'NEW' },
        after: { status: 'DONE' },
      });

      const reopened = await request(app)
        .patch(`/api/v1/admin/contact-messages/${id}`)
        .set('Authorization', admin.auth)
        .send({ status: 'READ' });
      expect(reopened.body.data).toMatchObject({
        status: 'READ',
        handledBy: null,
        handledAt: null,
      });

      const filtered = await request(app)
        .get('/api/v1/admin/contact-messages?status=READ')
        .set('Authorization', admin.auth);
      expect(filtered.body.data.map((m: { id: string }) => m.id)).toEqual([id]);
    });

    it('does not audit a status that does not change', async () => {
      const { id } = (await send(body())).body.data;
      const res = await request(app)
        .patch(`/api/v1/admin/contact-messages/${id}`)
        .set('Authorization', admin.auth)
        .send({ status: 'NEW' });
      expect(res.status).toBe(200);
      expect(await prisma.auditLog.count({ where: { entityId: id } })).toBe(0);
    });

    it('404 for an unknown message, 400 for a bad status', async () => {
      const missing = await request(app)
        .patch(`/api/v1/admin/contact-messages/${randomUUID()}`)
        .set('Authorization', admin.auth)
        .send({ status: 'READ' });
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('CONTACT_MESSAGE_NOT_FOUND');

      const bad = await request(app)
        .patch(`/api/v1/admin/contact-messages/${randomUUID()}`)
        .set('Authorization', admin.auth)
        .send({ status: 'CLOSED' });
      expect(bad.status).toBe(400);
    });

    it('401 without a login and 403 for a customer', async () => {
      const anonymous = await request(app).get('/api/v1/admin/contact-messages');
      expect(anonymous.status).toBe(401);

      const list = await request(app)
        .get('/api/v1/admin/contact-messages')
        .set('Authorization', customer.auth);
      expect(list.status).toBe(403);

      const { id } = (await send(body())).body.data;
      const patch = await request(app)
        .patch(`/api/v1/admin/contact-messages/${id}`)
        .set('Authorization', customer.auth)
        .send({ status: 'DONE' });
      expect(patch.status).toBe(403);
    });
  });
});
