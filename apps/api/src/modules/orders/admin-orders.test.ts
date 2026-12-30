import { randomUUID } from 'node:crypto';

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
const FEE = 5_000;

describe.skipIf(!testDatabaseUrl)('admin shop orders (integration)', () => {
  let prisma: PrismaClient;
  let app: Express;
  let skillId: number;
  let areaId: number;
  type Account = { id: string; auth: string };
  let admin: Account;
  let customer: Account;
  let productId: string;
  let counter = 0;
  let trx = 0;
  const PRICE = 10_000;

  const cloudinaryAdmin = {
    resource: vi.fn<CloudinaryAdmin['resource']>(async () => ({ bytes: 100_000, format: 'jpg' })),
    destroy: vi.fn<CloudinaryAdmin['destroy']>(async () => {}),
  };

  async function createUser(role: 'CUSTOMER' | 'ADMIN') {
    counter += 1;
    // Made-up test numbers (AGENTS.md hard rule 3).
    const phone = `+8801700007${String(100 + counter)}`;
    const user = await prisma.user.create({ data: { phone, name: `অ্যাডমিন শপ ${counter}`, role } });
    const { token } = await signAccessToken({ userId: user.id, role }, testEnv.JWT_ACCESS_SECRET);
    return { id: user.id, auth: `Bearer ${token}` };
  }

  /** A real order through POST /orders. */
  async function placeOrder(kind: 'cash-pickup' | 'bkash-home', quantity = 2) {
    trx += 1;
    const body =
      kind === 'cash-pickup'
        ? {
            items: [{ productId, quantity }],
            deliveryMethod: 'PICKUP',
            phone: '01700007999',
            paymentMethod: 'CASH',
            expectedTotal: PRICE * quantity,
          }
        : {
            items: [{ productId, quantity }],
            deliveryMethod: 'HOME_DELIVERY',
            address: 'বাড়ি ৭, পরীক্ষার রাস্তা',
            areaId,
            phone: '01700007999',
            paymentMethod: 'BKASH',
            trxId: `A${TAG}${trx}`,
            senderAccount: '01700007998',
            proofKey: buildUploadKey('PAYMENT_PROOF', customer.id, randomUUID()),
            expectedTotal: PRICE * quantity + FEE,
          };
    const response = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', customer.auth)
      .send(body);
    expect(response.status).toBe(201);
    return response.body.data as { id: string; orderNo: string; trxId: string | null };
  }

  const act = (id: string, path: string, body: Record<string, unknown> = {}, auth = admin.auth) =>
    request(app).post(`/api/v1/admin/orders/${id}/${path}`).set('Authorization', auth).send(body);

  const stockNow = async () =>
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock;

  beforeAll(async () => {
    prisma = createTestPrisma();
    skillId = (
      await prisma.skill.create({ data: { slug: `ao-${TAG}`, nameBn: 'প্লাম্বার', nameEn: 'P' } })
    ).id;
    areaId = (await prisma.area.create({ data: { nameBn: `আ ${TAG}`, type: 'UNION' } })).id;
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
    productId = (
      await prisma.product.create({
        data: {
          nameBn: `কল ${TAG}`,
          storeId: await ownStoreId(prisma),
          price: PRICE,
          unit: 'PIECE',
          stock: 10,
          skills: { create: [{ skillId }] },
        },
      })
    ).id;
  });

  it('runs a cash pickup order to delivery, taking the stock on confirm', async () => {
    const order = await placeOrder('cash-pickup', 3);

    const confirmed = await act(order.id, 'confirm', { note: 'স্টক আছে' });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data).toMatchObject({
      status: 'CONFIRMED',
      paymentStatus: 'PENDING',
      actions: ['MARK_READY', 'CANCEL'],
    });
    expect(confirmed.body.data.confirmedAt).not.toBeNull();
    expect(await stockNow()).toBe(7);
    // Staff see the store each line was sold from.
    expect(confirmed.body.data.items[0].store).toEqual({
      id: await ownStoreId(prisma),
      nameBn: 'নিজের দোকান',
      isOwn: true,
    });

    expect((await act(order.id, 'dispatch')).body.error.code).toBe('ORDER_STATUS_CONFLICT');
    expect((await act(order.id, 'ready')).body.data.status).toBe('READY_FOR_PICKUP');
    const delivered = await act(order.id, 'deliver');
    expect(delivered.body.data).toMatchObject({ status: 'DELIVERED', paymentStatus: 'PAID' });
    expect(delivered.body.data.history.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      'PLACED',
      'CONFIRMED',
      'READY_FOR_PICKUP',
      'DELIVERED',
    ]);
    expect(delivered.body.data.history[1]).toMatchObject({
      note: 'স্টক আছে',
      changedBy: { id: admin.id },
    });

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'ORDER_CONFIRM', entityId: order.id },
    });
    expect(audit?.before).toEqual({ status: 'PLACED', paymentStatus: 'PENDING' });
    const notices = await prisma.notification.findMany({
      where: { userId: customer.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(notices.map((n) => n.type)).toEqual([
      'ORDER_CONFIRMED',
      'ORDER_READY_FOR_PICKUP',
      'ORDER_DELIVERED',
    ]);
  });

  it('confirms a wallet order only after the payment is verified, and cancels with a refund', async () => {
    const order = await placeOrder('bkash-home', 2);

    const early = await act(order.id, 'confirm');
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('ORDER_PAYMENT_NOT_VERIFIED');

    const verified = await act(order.id, 'payment', { decision: 'VERIFIED' });
    expect(verified.status).toBe(200);
    expect(verified.body.data).toMatchObject({
      paymentStatus: 'PAID',
      paymentVerifiedBy: { id: admin.id },
      buyer: { id: customer.id, role: 'CUSTOMER' },
    });
    expect(verified.body.data.proofUrl).toContain('demo-cloud');
    const again = await act(order.id, 'payment', { decision: 'VERIFIED' });
    expect(again.body.error.code).toBe('ORDER_PAYMENT_ALREADY_REVIEWED');

    expect((await act(order.id, 'confirm')).body.data.status).toBe('CONFIRMED');
    expect(await stockNow()).toBe(8);
    expect((await act(order.id, 'dispatch')).body.data.status).toBe('OUT_FOR_DELIVERY');

    const cancelled = await act(order.id, 'cancel', { reason: 'ঠিকানায় কেউ নেই' });
    expect(cancelled.body.data).toMatchObject({
      status: 'CANCELLED',
      paymentStatus: 'REFUNDED',
      cancelledReason: 'ঠিকানায় কেউ নেই',
    });
    expect(await stockNow()).toBe(10);
    const notice = await prisma.notification.findFirst({
      where: { userId: customer.id, type: 'ORDER_CANCELLED' },
    });
    expect(notice?.body).toContain('ঠিকানায় কেউ নেই');
  });

  it('rejects a payment with a reason and tells the buyer', async () => {
    const order = await placeOrder('bkash-home');
    const noNote = await act(order.id, 'payment', { decision: 'REJECTED' });
    expect(noNote.status).toBe(400);
    expect(noNote.body.error.details[0].path).toBe('body.note');

    const rejected = await act(order.id, 'payment', { decision: 'REJECTED', note: 'TrxID মেলেনি' });
    expect(rejected.body.data).toMatchObject({ paymentStatus: 'FAILED', paymentVerifiedBy: null });
    const notice = await prisma.notification.findFirst({
      where: { userId: customer.id, type: 'ORDER_PAYMENT_REJECTED' },
    });
    expect(notice?.body).toContain('TrxID মেলেনি');
    const audit = await prisma.auditLog.findFirst({
      where: { action: 'ORDER_PAYMENT_REJECTED', entityId: order.id },
    });
    expect(audit?.after).toEqual({ paymentStatus: 'FAILED', note: 'TrxID মেলেনি' });
  });

  it('refuses to confirm without enough stock and leaves the stock alone', async () => {
    const order = await placeOrder('cash-pickup', 4);
    await prisma.product.update({ where: { id: productId }, data: { stock: 3 } });
    const response = await act(order.id, 'confirm');
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('OUT_OF_STOCK');
    expect(await stockNow()).toBe(3);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe(
      'PLACED',
    );
  });

  it('lists and filters orders, and counts them on the dashboard', async () => {
    const cash = await placeOrder('cash-pickup');
    const wallet = await placeOrder('bkash-home');
    await act(cash.id, 'confirm');

    const all = await request(app).get('/api/v1/admin/orders').set('Authorization', admin.auth);
    expect(all.status).toBe(200);
    expect(all.body.data.map((o: { id: string }) => o.id)).toEqual([wallet.id, cash.id]);
    expect(all.body.data[0].buyer.phone).toMatch(/^\+880/);

    const placed = await request(app)
      .get('/api/v1/admin/orders?status=PLACED')
      .set('Authorization', admin.auth);
    expect(placed.body.data.map((o: { id: string }) => o.id)).toEqual([wallet.id]);
    const byNo = await request(app)
      .get(`/api/v1/admin/orders?q=${cash.orderNo}`)
      .set('Authorization', admin.auth);
    expect(byNo.body.data.map((o: { id: string }) => o.id)).toEqual([cash.id]);
    const byTrx = await request(app)
      .get(`/api/v1/admin/orders?q=${(wallet.trxId ?? '').slice(0, 6).toLowerCase()}`)
      .set('Authorization', admin.auth);
    expect(byTrx.body.data.map((o: { id: string }) => o.id)).toEqual([wallet.id]);

    const stats = await request(app).get('/api/v1/admin/stats').set('Authorization', admin.auth);
    expect(stats.body.data.shop).toMatchObject({
      pendingOrders: 1,
      activeOrders: 1,
      pendingPayments: 1,
      salesThisMonth: 0,
    });
  });

  it('is for admins only', async () => {
    const order = await placeOrder('cash-pickup');
    expect((await act(order.id, 'confirm', {}, customer.auth)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/orders')).status).toBe(401);
    const missing = await act(randomUUID(), 'confirm');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('ORDER_NOT_FOUND');
  });

  describe('PATCH /admin/orders/:id', () => {
    const edit = (id: string, body: object, auth = admin.auth) =>
      request(app).patch(`/api/v1/admin/orders/${id}`).set('Authorization', auth).send(body);

    it('changes the phone and the quantity of a cash order, and counts the total again', async () => {
      const order = await placeOrder('cash-pickup', 2);
      const res = await edit(order.id, {
        phone: '01700007997',
        items: [{ productId, quantity: 5 }],
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        phone: '+8801700007997',
        subtotal: PRICE * 5,
        total: PRICE * 5,
        items: [{ quantity: 5, lineTotal: PRICE * 5 }],
      });
      expect(res.body.data.history.at(-1)).toMatchObject({
        fromStatus: 'PLACED',
        toStatus: 'PLACED',
      });
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'ORDER_UPDATED' } });
      expect(log.before).toMatchObject({ items: { [productId]: 2 } });
    });

    it('keeps the quantities of a wallet order, but corrects its address', async () => {
      const order = await placeOrder('bkash-home');
      const items = [{ productId, quantity: 1 }];
      expect((await edit(order.id, { items })).status).toBe(409);
      const res = await edit(order.id, { address: 'নতুন ঠিকানা, পরীক্ষা' });
      expect(res.body.data).toMatchObject({
        address: 'নতুন ঠিকানা, পরীক্ষা',
        total: PRICE * 2 + FEE,
      });
    });

    it('refuses a new product, a pickup address, a closed order and a customer', async () => {
      const order = await placeOrder('cash-pickup');
      const stranger = [{ productId: randomUUID(), quantity: 1 }];
      expect((await edit(order.id, { items: stranger })).status).toBe(400);
      expect((await edit(order.id, {})).status).toBe(400);
      expect((await edit(order.id, { address: 'নতুন ঠিকানা' })).status).toBe(409);
      expect((await edit(order.id, { note: 'x' }, customer.auth)).status).toBe(403);
      expect((await act(order.id, 'cancel', { reason: 'পরীক্ষা' })).status).toBe(200);
      expect((await edit(order.id, { phone: '01700007996' })).status).toBe(409);
    });
  });
});
