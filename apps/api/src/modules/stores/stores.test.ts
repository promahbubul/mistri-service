import { randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import { buildUploadKey } from '../../contracts/index.ts';
import ExcelJS from 'exceljs';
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

  // Orders go first (resetAuthTables): their lines point at products and stores.
  afterAll(async () => {
    await resetAuthTables(prisma);
    await cleanup();
    await prisma.skill.deleteMany({ where: { id: skillId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    await cleanup();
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

  describe('sales and profit', () => {
    let other: number;
    let orderCount = 0;

    async function product(
      nameBn: string,
      storeId: number,
      price: number,
      costPrice: number | null,
    ) {
      const row = await prisma.product.create({
        data: {
          nameBn: `${nameBn} ${TAG}`,
          storeId,
          price,
          costPrice,
          unit: 'PIECE',
          stock: 10,
          skills: { create: [{ skillId }] },
          images: { create: [{ mediaKey: buildUploadKey('PRODUCT', admin.id, randomUUID()) }] },
        },
      });
      return row;
    }

    type Line = { product: Awaited<ReturnType<typeof product>>; quantity: number };

    /** An order straight in the database, its lines saved like orders.service does. */
    async function order(
      status: 'DELIVERED' | 'CANCELLED',
      deliveredAt: Date | null,
      lines: Line[],
    ) {
      orderCount += 1;
      const subtotal = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
      await prisma.order.create({
        data: {
          orderNo: `S${TAG.slice(0, 4)}-${String(orderCount).padStart(6, '0')}`,
          buyerId: customer.id,
          status,
          deliveryMethod: 'HOME_DELIVERY',
          address: 'পরীক্ষার ঠিকানা',
          phone: '+8801700006999',
          subtotal,
          deliveryFee: 3_000,
          total: subtotal + 3_000,
          paymentMethod: 'CASH',
          deliveredAt,
          items: {
            create: lines.map((l) => ({
              productId: l.product.id,
              storeId: l.product.storeId,
              nameBn: l.product.nameBn,
              unitPrice: l.product.price,
              unitCost: l.product.costPrice,
              quantity: l.quantity,
              lineTotal: l.product.price * l.quantity,
            })),
          },
        },
      });
    }

    beforeEach(async () => {
      other = (await prisma.store.create({ data: { nameBn: storeName('sales') } })).id;
      const fan = await product('ফ্যান', ownId, 10_000, 8_000);
      const pipe = await product('পাইপ', other, 7_000, 5_000);
      const tape = await product('টেপ', other, 4_000, null);
      // 2026-11-10 in Dhaka: counted.
      await order('DELIVERED', new Date('2026-11-10T06:00:00.000Z'), [
        { product: fan, quantity: 2 },
        { product: pipe, quantity: 3 },
        { product: tape, quantity: 1 },
      ]);
      // 2026-10-31 23:59 in Dhaka: the day before the range.
      await order('DELIVERED', new Date('2026-10-31T17:59:00.000Z'), [
        { product: fan, quantity: 5 },
      ]);
      // Never delivered: not a sale.
      await order('CANCELLED', null, [{ product: pipe, quantity: 4 }]);
    });

    const sales = (query: string, auth = admin.auth) =>
      request(app).get(`/api/v1/admin/stores/sales?${query}`).set('Authorization', auth);

    it('sums delivered lines per store and product, without the delivery fee', async () => {
      const res = await sales('from=2026-11-01&to=2026-11-30').expect(200);
      expect(res.body.data.totals).toEqual({
        quantity: 6,
        revenue: 45_000,
        cost: 31_000,
        profit: 10_000,
        unpricedQuantity: 1,
        payable: 15_000,
      });
      expect(res.body.data.stores).toEqual([
        expect.objectContaining({
          store: { id: ownId, nameBn: expect.any(String), isOwn: true },
          quantity: 2,
          revenue: 20_000,
          cost: 16_000,
          profit: 4_000,
          unpricedQuantity: 0,
          payable: 0,
        }),
        expect.objectContaining({
          store: { id: other, nameBn: storeName('sales'), isOwn: false },
          quantity: 4,
          revenue: 25_000,
          cost: 15_000,
          profit: 6_000,
          unpricedQuantity: 1,
          payable: 15_000,
        }),
      ]);
      expect(
        res.body.data.products.map((p: { nameBn: string; revenue: number }) => [
          p.nameBn,
          p.revenue,
        ]),
      ).toEqual([
        [`পাইপ ${TAG}`, 21_000],
        [`ফ্যান ${TAG}`, 20_000],
        [`টেপ ${TAG}`, 4_000],
      ]);
    });

    it('filters by store', async () => {
      const res = await sales(`from=2026-11-01&to=2026-11-30&storeId=${other}`).expect(200);
      expect(res.body.data.stores).toHaveLength(1);
      expect(res.body.data.totals).toMatchObject({ revenue: 25_000, payable: 15_000 });
    });

    it('downloads the same figures as an Excel file', async () => {
      const response = await request(app)
        .get('/api/v1/admin/reports/store-sales?from=2026-11-01&to=2026-11-30')
        .set('Authorization', admin.auth)
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        })
        .expect(200);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(Uint8Array.from(response.body as Buffer).buffer);
      const rows: ExcelJS.CellValue[][] = [];
      workbook.worksheets[0]?.eachRow((row) => {
        rows.push((row.values as ExcelJS.CellValue[]).slice(1));
      });
      expect(rows.slice(1)).toEqual([
        [storeName('sales'), `পাইপ ${TAG}`, 3, 210, 150, 60, 0],
        [expect.any(String), `ফ্যান ${TAG}`, 2, 200, 160, 40, 0],
        [storeName('sales'), `টেপ ${TAG}`, 1, 40, 0, 0, 1],
      ]);
    });

    it('is for ADMIN only and checks the range', async () => {
      await request(app)
        .get('/api/v1/admin/stores/sales?from=2026-11-01&to=2026-11-30')
        .expect(401);
      await sales('from=2026-11-01&to=2026-11-30', manager.auth).expect(403);
      await sales('from=2026-11-01&to=2026-11-30', customer.auth).expect(403);
      const bad = await sales('from=2026-11-30&to=2026-11-01').expect(400);
      expect(bad.body.error.details[0].path).toBe('query.to');
    });
  });
});
