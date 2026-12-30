import { randomBytes, randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../db/index.ts';
import { SHOP_DELIVERY_FEE_SETTING_KEY, buildUploadKey } from '../../contracts/index.ts';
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
  ownStoreId,
} from '../../test/helpers.ts';

const TAG = randomUUID().slice(0, 8);
const FEE = 6_000;

describe.skipIf(!testDatabaseUrl)('shop orders (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  type Account = { id: string; auth: string };
  let admin: Account;
  let customer: Account;
  let worker: Account;
  type TestProduct = { id: string; price: number; storeId: number };
  let wire: TestProduct;
  let pipe: TestProduct;
  let counter = 0;
  let trx = 0;

  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async () => ({ bytes: 100_000, format: 'jpg' })),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };

  async function createUser(role: 'CUSTOMER' | 'WORKER' | 'ADMIN') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700006${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `ক্রেতা ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  async function createProduct(nameBn: string, price: number, isActive = true) {
    const product = await prisma.product.create({
      data: {
        nameBn,
        storeId: await ownStoreId(prisma),
        price,
        costPrice: 9_000,
        unit: 'PIECE',
        stock: 10,
        isActive,
        skills: { create: [{ skillId }] },
        images: { create: [{ mediaKey: buildUploadKey('PRODUCT', admin.id, randomUUID()) }] },
      },
    });
    return { id: product.id, price, storeId: product.storeId };
  }

  const nextTrx = () => {
    trx += 1;
    return `T${TAG}${trx}`.toUpperCase();
  };

  function pickupCash(extra: Record<string, unknown> = {}) {
    return {
      items: [
        { productId: wire.id, quantity: 2 },
        { productId: pipe.id, quantity: 1 },
      ],
      deliveryMethod: 'PICKUP',
      phone: '01700006999',
      paymentMethod: 'CASH',
      expectedTotal: wire.price * 2 + pipe.price,
      ...extra,
    };
  }

  function homeBkash(extra: Record<string, unknown> = {}) {
    return {
      items: [{ productId: wire.id, quantity: 1 }],
      deliveryMethod: 'HOME_DELIVERY',
      address: 'বাড়ি ১২, ফুলবাড়িয়া বাজার',
      areaId,
      phone: '01700006999',
      paymentMethod: 'BKASH',
      trxId: nextTrx(),
      senderAccount: '01700006998',
      expectedTotal: wire.price + FEE,
      ...extra,
    };
  }

  const place = (body: Record<string, unknown>, auth = customer.auth) =>
    request(app).post('/api/v1/orders').set('Authorization', auth).send(body);

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({
        data: { slug: `os-${TAG}`, nameBn: 'ইলেকট্রিশিয়ান', nameEn: 'E' },
      })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `অ ${TAG}`, type: 'UNION' } })).id;
    await prisma.appSetting.upsert({
      where: { key: SHOP_DELIVERY_FEE_SETTING_KEY },
      update: { value: FEE },
      create: { key: SHOP_DELIVERY_FEE_SETTING_KEY, value: FEE },
    });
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
    await prisma.product.deleteMany({ where: { skills: { some: { skillId } } } });
    await prisma.appSetting.deleteMany({ where: { key: SHOP_DELIVERY_FEE_SETTING_KEY } });
    await prisma.skill.delete({ where: { id: skillId } });
    await prisma.area.delete({ where: { id: areaId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await resetAuthTables(prisma);
    await prisma.product.deleteMany({ where: { skills: { some: { skillId } } } });
    admin = await createUser('ADMIN');
    customer = await createUser('CUSTOMER');
    worker = await createUser('WORKER');
    wire = await createProduct(`তার ${TAG}`, 12_050);
    pipe = await createProduct(`পাইপ ${TAG}`, 30_000);
  });

  describe('POST /orders', () => {
    it('places a cash pickup order with prices from the database', async () => {
      const response = await place(pickupCash());
      expect(response.status).toBe(201);
      const order = response.body.data;
      expect(order.orderNo).toMatch(/^O\d{2}-\d{6}$/);
      expect(order).toMatchObject({
        status: 'PLACED',
        deliveryMethod: 'PICKUP',
        address: null,
        area: null,
        phone: '+8801700006999',
        subtotal: 54_100,
        deliveryFee: 0,
        total: 54_100,
        paymentMethod: 'CASH',
        paymentStatus: 'PENDING',
        trxId: null,
        actions: ['CANCEL'],
      });
      expect(order.items).toHaveLength(2);
      expect(order.items.find((i: { productId: string }) => i.productId === wire.id)).toMatchObject(
        { nameBn: `তার ${TAG}`, unitPrice: 12_050, quantity: 2, lineTotal: 24_100 },
      );
      expect(order.items[0].imageUrl).toContain('demo-cloud');
      // Customers never see the store.
      expect(order.items[0]).not.toHaveProperty('store');
      // Each line keeps the product's store and cost price as they were when ordered.
      const lines = await prisma.orderItem.findMany({ where: { orderId: order.id } });
      expect(lines.every((l) => l.storeId === wire.storeId && l.unitCost === 9_000)).toBe(true);
      expect(order.history).toEqual([
        expect.objectContaining({ fromStatus: null, toStatus: 'PLACED', note: null }),
      ]);

      const notice = await prisma.notification.findFirst({ where: { type: 'ORDER_PLACED' } });
      expect(notice?.userId).toBe(admin.id);
      expect(notice?.body).toContain(order.orderNo);
      // Stock is taken only when the admin confirms.
      expect((await prisma.product.findUnique({ where: { id: wire.id } }))?.stock).toBe(10);
    });

    it('places a bKash home delivery order with the delivery fee', async () => {
      const body = homeBkash();
      const response = await place(body, worker.auth);
      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        deliveryMethod: 'HOME_DELIVERY',
        address: 'বাড়ি ১২, ফুলবাড়িয়া বাজার',
        area: expect.objectContaining({ id: areaId }),
        deliveryFee: FEE,
        total: wire.price + FEE,
        paymentMethod: 'BKASH',
        trxId: body.trxId,
        senderAccount: '+8801700006998',
      });
    });

    it('refuses a changed price, an inactive product and a used TrxID', async () => {
      const changed = await place(pickupCash({ expectedTotal: 1 }));
      expect(changed.status).toBe(409);
      expect(changed.body.error.code).toBe('ORDER_PRICE_CHANGED');

      const hidden = await createProduct(`লুকানো ${TAG}`, 100, false);
      const unavailable = await place(
        pickupCash({ items: [{ productId: hidden.id, quantity: 1 }], expectedTotal: 100 }),
      );
      expect(unavailable.status).toBe(409);
      expect(unavailable.body.error.code).toBe('PRODUCT_UNAVAILABLE');

      const first = homeBkash();
      expect((await place(first)).status).toBe(201);
      const again = await place(homeBkash({ trxId: first.trxId }), worker.auth);
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('TRX_ID_ALREADY_USED');

      // A TrxID already used for a commission settlement cannot pay for an order.
      const workerRow = await prisma.worker.create({
        data: {
          userId: worker.id,
          nidNumberEnc: 'v1.not.a.real',
          nidNumberHash: randomBytes(32).toString('hex'),
          nidFrontKey: `nid/${worker.id}/${randomUUID()}`,
          nidBackKey: `nid/${worker.id}/${randomUUID()}`,
        },
      });
      const settled = nextTrx();
      await prisma.commissionSettlement.create({
        data: { workerId: workerRow.id, amount: 1_000, method: 'BKASH', trxId: settled },
      });
      const fromSettlement = await place(homeBkash({ trxId: settled }));
      expect(fromSettlement.status).toBe(409);
      expect(fromSettlement.body.error.code).toBe('TRX_ID_ALREADY_USED');
      expect(await prisma.order.count()).toBe(1);
    });

    it('validates the body and refuses admins and guests', async () => {
      const noAddress = await place(homeBkash({ address: undefined }));
      expect(noAddress.status).toBe(400);
      expect(noAddress.body.error.details[0].path).toBe('body.address');

      const noTrx = await place(homeBkash({ trxId: undefined }));
      expect(noTrx.status).toBe(400);
      expect(noTrx.body.error.details[0].path).toBe('body.trxId');

      const badArea = await place(homeBkash({ areaId: 2_000_000_000 }));
      expect(badArea.status).toBe(400);
      expect(badArea.body.error.details[0].path).toBe('body.areaId');

      expect((await place(pickupCash(), admin.auth)).status).toBe(403);
      expect((await request(app).post('/api/v1/orders').send(pickupCash())).status).toBe(401);
    });
  });

  describe('my orders', () => {
    it('lists only my orders, newest first, and hides others', async () => {
      const older = await place(pickupCash());
      const newer = await place(pickupCash());
      const theirs = await place(pickupCash(), worker.auth);

      const first = await request(app)
        .get('/api/v1/orders?limit=1')
        .set('Authorization', customer.auth);
      expect(first.status).toBe(200);
      expect(first.body.data.map((o: { id: string }) => o.id)).toEqual([newer.body.data.id]);
      const second = await request(app)
        .get(`/api/v1/orders?limit=1&cursor=${first.body.meta.nextCursor}`)
        .set('Authorization', customer.auth);
      expect(second.body.data.map((o: { id: string }) => o.id)).toEqual([older.body.data.id]);
      expect(second.body.meta.nextCursor).toBeNull();

      const other = await request(app)
        .get(`/api/v1/orders/${theirs.body.data.id}`)
        .set('Authorization', customer.auth);
      expect(other.status).toBe(404);
      expect(other.body.error.code).toBe('ORDER_NOT_FOUND');
      const mine = await request(app)
        .get(`/api/v1/orders/${older.body.data.id}`)
        .set('Authorization', customer.auth);
      expect(mine.status).toBe(200);
      expect(mine.body.data.history).toHaveLength(1);
    });

    it('lets the buyer cancel a placed order once', async () => {
      const placed = await place(pickupCash());
      const id = placed.body.data.id as string;
      const cancel = (auth = customer.auth) =>
        request(app)
          .post(`/api/v1/orders/${id}/cancel`)
          .set('Authorization', auth)
          .send({ reason: 'ভুল করে দিয়েছি' });

      expect((await cancel(worker.auth)).status).toBe(404);
      const done = await cancel();
      expect(done.status).toBe(200);
      expect(done.body.data).toMatchObject({
        status: 'CANCELLED',
        cancelledReason: 'ভুল করে দিয়েছি',
        actions: [],
      });
      expect(done.body.data.cancelledAt).not.toBeNull();
      expect(done.body.data.history.at(-1)).toMatchObject({
        fromStatus: 'PLACED',
        toStatus: 'CANCELLED',
        note: 'ভুল করে দিয়েছি',
      });
      const notices = await prisma.notification.findMany({ where: { type: 'ORDER_CANCELLED' } });
      expect(notices.map((n) => n.userId)).toEqual([admin.id]);

      const twice = await cancel();
      expect(twice.status).toBe(409);
      expect(twice.body.error.code).toBe('ORDER_STATUS_CONFLICT');

      const noReason = await request(app)
        .post(`/api/v1/orders/${id}/cancel`)
        .set('Authorization', customer.auth)
        .send({});
      expect(noReason.status).toBe(400);
    });

    it('takes a new TrxID only after the payment was rejected', async () => {
      const placed = await place(homeBkash());
      const id = placed.body.data.id as string;
      const resubmit = (trxId: string) =>
        request(app)
          .post(`/api/v1/orders/${id}/payment`)
          .set('Authorization', customer.auth)
          .send({ paymentMethod: 'NAGAD', trxId, senderAccount: '01700006997' });

      const tooEarly = await resubmit(nextTrx());
      expect(tooEarly.status).toBe(409);
      expect(tooEarly.body.error.code).toBe('ORDER_STATUS_CONFLICT');

      await prisma.order.update({ where: { id }, data: { paymentStatus: 'FAILED' } });
      const fresh = nextTrx();
      const response = await resubmit(fresh);
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        paymentMethod: 'NAGAD',
        paymentStatus: 'PENDING',
        trxId: fresh,
        senderAccount: '+8801700006997',
      });
    });
  });
});
