import { randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import { buildUploadKey } from '../../contracts/index.ts';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../../app.ts';
import { createStorage, type CloudinaryAdmin } from '../../lib/storage.ts';
import { signAccessToken } from '../../lib/tokens.ts';
import {
  createTestPrisma,
  ownStoreId,
  resetAuthTables,
  testDatabaseUrl,
  testEnv,
  testLogger,
} from '../../test/helpers.ts';

const TAG = randomUUID().slice(0, 8);

describe.skipIf(!testDatabaseUrl)('shop stores (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let ownId: number;
  type Account = { id: string; auth: string };
  let admin: Account;
  let manager: Account;
  let customer: Account;
  let counter = 0;

  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async () => ({ bytes: 100_000, format: 'jpg' })),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };

  async function createUser(role: 'CUSTOMER' | 'ADMIN' | 'MANAGER') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700006${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `দোকান ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  const storeName = (suffix: string) => `রহিম স্টোর ${TAG} ${suffix}`;

  const createStore = (auth: string, extra: Record<string, unknown> = {}) =>
    request(app)
      .post('/api/v1/admin/stores')
      .set('Authorization', auth)
      .send({ nameBn: storeName('a'), ...extra });

  const productBody = (extra: Record<string, unknown> = {}) => ({
    nameBn: `সুইচ ${TAG} ${randomUUID().slice(0, 4)}`,
    price: 10_000,
    unit: 'PIECE',
    stock: 5,
    skillIds: [skillId],
    imageKeys: [buildUploadKey('PRODUCT', admin.id, randomUUID())],
    ...extra,
  });

  const cleanup = async () => {
    await prisma.product.deleteMany({ where: { skills: { some: { skillId } } } });
    await prisma.store.deleteMany({ where: { nameBn: { contains: TAG } } });
  };

  beforeAll(async () => {
    prisma = createTestPrisma();
    ownId = await ownStoreId(prisma);
    skillId = (
      await prisma.skill.create({
        data: { slug: `st-${TAG}`, nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'E' },
      })
    ).id;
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
    await cleanup();
    await resetAuthTables(prisma);
    await prisma.skill.deleteMany({ where: { id: skillId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await cleanup();
    await resetAuthTables(prisma);
    admin = await createUser('ADMIN');
    manager = await createUser('MANAGER');
    customer = await createUser('CUSTOMER');
  });

  describe('store CRUD', () => {
    it('creates a store, lists it after our own, and audits it', async () => {
      const res = await createStore(manager.auth, {
        ownerName: 'রহিম',
        phone: '01700000000',
        address: '',
      }).expect(201);
      expect(res.body.data).toMatchObject({
        nameBn: storeName('a'),
        isOwn: false,
        ownerName: 'রহিম',
        phone: '+8801700000000',
        address: null,
        isActive: true,
        productCount: 0,
      });

      const list = await request(app)
        .get('/api/v1/admin/stores')
        .set('Authorization', admin.auth)
        .expect(200);
      expect(list.body.data[0]).toMatchObject({ id: ownId, isOwn: true });
      expect(list.body.data.map((s: { id: number }) => s.id)).toContain(res.body.data.id);

      const audit = await prisma.auditLog.findFirst({ where: { action: 'STORE_CREATED' } });
      expect(audit).toMatchObject({ actorId: manager.id, entity: 'Store' });
    });

    it('rejects a blank name and a duplicate name', async () => {
      const blank = await createStore(admin.auth, { nameBn: ' ' }).expect(400);
      expect(blank.body.error.code).toBe('VALIDATION_ERROR');

      await createStore(admin.auth).expect(201);
      const dup = await createStore(admin.auth).expect(409);
      expect(dup.body.error.code).toBe('STORE_NAME_TAKEN');
    });

    it('updates a store but will not switch our own store off', async () => {
      const { body } = await createStore(admin.auth).expect(201);
      const res = await request(app)
        .patch(`/api/v1/admin/stores/${body.data.id}`)
        .set('Authorization', admin.auth)
        .send({ isActive: false, note: 'বন্ধ' })
        .expect(200);
      expect(res.body.data).toMatchObject({ isActive: false, note: 'বন্ধ' });

      const own = await request(app)
        .patch(`/api/v1/admin/stores/${ownId}`)
        .set('Authorization', admin.auth)
        .send({ isActive: false })
        .expect(409);
      expect(own.body.error.code).toBe('OWN_STORE_LOCKED');

      await request(app)
        .patch('/api/v1/admin/stores/999999999')
        .set('Authorization', admin.auth)
        .send({ note: 'x' })
        .expect(404);
    });

    it('deletes an unused store but not our own or one with products', async () => {
      const unused = (await createStore(admin.auth).expect(201)).body.data;
      await request(app)
        .delete(`/api/v1/admin/stores/${unused.id}`)
        .set('Authorization', admin.auth)
        .expect(204);

      const own = await request(app)
        .delete(`/api/v1/admin/stores/${ownId}`)
        .set('Authorization', admin.auth)
        .expect(409);
      expect(own.body.error.code).toBe('OWN_STORE_LOCKED');

      const used = (await createStore(admin.auth, { nameBn: storeName('b') }).expect(201)).body
        .data;
      await request(app)
        .post('/api/v1/admin/products')
        .set('Authorization', admin.auth)
        .send(productBody({ storeId: used.id }))
        .expect(201);
      const inUse = await request(app)
        .delete(`/api/v1/admin/stores/${used.id}`)
        .set('Authorization', admin.auth)
        .expect(409);
      expect(inUse.body.error.code).toBe('STORE_IN_USE');
    });

    it('needs a staff token', async () => {
      await request(app).get('/api/v1/admin/stores').expect(401);
      await request(app)
        .get('/api/v1/admin/stores')
        .set('Authorization', customer.auth)
        .expect(403);
      await createStore(customer.auth).expect(403);
    });
  });

  describe('product store and cost price', () => {
    it('puts a product in our own store when no store is sent', async () => {
      const res = await request(app)
        .post('/api/v1/admin/products')
        .set('Authorization', admin.auth)
        .send(productBody({ costPrice: 8_000 }))
        .expect(201);
      expect(res.body.data.store).toMatchObject({ id: ownId, isOwn: true });
      expect(res.body.data.costPrice).toBe(8_000);
    });

    it('rejects an inactive or unknown store', async () => {
      const store = (await createStore(admin.auth, { isActive: false }).expect(201)).body.data;
      const inactive = await request(app)
        .post('/api/v1/admin/products')
        .set('Authorization', admin.auth)
        .send(productBody({ storeId: store.id }))
        .expect(400);
      expect(inactive.body.error.details[0].path).toBe('body.storeId');

      await request(app)
        .post('/api/v1/admin/products')
        .set('Authorization', admin.auth)
        .send(productBody({ storeId: 999_999_999 }))
        .expect(400);
    });

    it('hides the cost price from a manager and refuses one sent by a manager', async () => {
      const created = await request(app)
        .post('/api/v1/admin/products')
        .set('Authorization', admin.auth)
        .send(productBody({ costPrice: 7_500 }))
        .expect(201);

      const seen = await request(app)
        .get('/api/v1/admin/products')
        .set('Authorization', manager.auth)
        .query({ storeId: ownId })
        .expect(200);
      const row = seen.body.data.find((p: { id: number }) => p.id === created.body.data.id);
      expect(row).toBeDefined();
      expect(row).not.toHaveProperty('costPrice');
      expect(row.store).toMatchObject({ id: ownId });

      await request(app)
        .post('/api/v1/admin/products')
        .set('Authorization', manager.auth)
        .send(productBody({ costPrice: 7_500 }))
        .expect(403);
      await request(app)
        .patch(`/api/v1/admin/products/${created.body.data.id}`)
        .set('Authorization', manager.auth)
        .send({ costPrice: 1 })
        .expect(403);
      await request(app)
        .post('/api/v1/admin/products')
        .set('Authorization', manager.auth)
        .send(productBody({ imageKeys: [buildUploadKey('PRODUCT', manager.id, randomUUID())] }))
        .expect(201);
    });
  });
});
