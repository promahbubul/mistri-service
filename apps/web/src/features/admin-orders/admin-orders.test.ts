import {
  adminOrderDetailSchema,
  adminOrderSchema,
  adminProductSchema,
  adminStatsSchema,
  dataResponse,
  orderDetailSchema,
  paginatedResponse,
  type AdminOrder,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { actionText, adminOrderHint, searchText, toActionRequest } from './actions';
import { draftOfOrder, toAdminUpdateOrderBody } from './draft';

const cash = {
  status: 'PLACED',
  deliveryMethod: 'PICKUP',
  paymentMethod: 'CASH',
  paymentStatus: 'PENDING',
  total: 9_000,
} as const;
const wallet = { ...cash, paymentMethod: 'BKASH' } as const;

describe('order texts for the admin', () => {
  it('reminds of the cash before closing a cash order only', () => {
    expect(actionText('DELIVER', cash).question).toContain('৳৯০');
    expect(actionText('DELIVER', wallet).question).not.toContain('৳');
  });

  it('warns about money to give back and stock that returns', () => {
    const cancel = (order: Parameters<typeof actionText>[1]) =>
      actionText('CANCEL', order).question;
    expect(cancel(cash)).not.toContain('ফেরত');
    expect(cancel(wallet)).toContain('যাচাই হয়নি');
    const paid = cancel({ ...wallet, status: 'CONFIRMED', paymentStatus: 'PAID' });
    expect(paid).toContain('ফেরত দিতে হবে');
    expect(paid).toContain('স্টকে যোগ হবে');
  });

  it('says what a new order waits for', () => {
    expect(adminOrderHint(cash)).toContain('নিশ্চিত করুন');
    expect(adminOrderHint(wallet)).toContain('যাচাই করুন');
    expect(adminOrderHint({ ...wallet, paymentStatus: 'FAILED' })).toContain('মেলেনি');
  });

  it('needs a reason to cancel, no note for the rest', () => {
    expect(toActionRequest('CANCEL', ' ')).toEqual({ ok: false, error: 'বাতিলের কারণ লিখুন' });
    expect(toActionRequest('CONFIRM', ' ')).toMatchObject({
      ok: true,
      request: { action: 'CONFIRM' },
    });
    expect(toActionRequest('CONFIRM', 'ক'.repeat(256)).ok).toBe(false);
  });

  it('reads numbers typed in Bangla, in small letters or with spaces', () => {
    expect(searchText(' o২৬-০০০০০১ ')).toBe('O26-000001');
    expect(searchText('sh6a 8s')).toBe('SH6A8S');
    expect(searchText('  ')).toBeUndefined();
  });
});

describe('admin orders (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const list = async (params: Record<string, unknown> = {}) =>
    (
      await apiRequest(
        { url: '/admin/orders', params: { limit: 50, ...params } },
        paginatedResponse(adminOrderSchema),
        client,
      )
    ).data;
  const post = async (id: string, route: string, data: unknown = {}) =>
    (
      await apiRequest(
        { url: `/admin/orders/${id}/${route}`, method: 'POST', data },
        dataResponse(adminOrderDetailSchema),
        client,
      )
    ).data;
  const products = async () =>
    (
      await apiRequest(
        { url: '/admin/products', params: { limit: 50 } },
        paginatedResponse(adminProductSchema),
        client,
      )
    ).data;
  const stockOf = async (order: AdminOrder) =>
    (await products()).find((p) => p.id === order.items[0]?.productId)?.stock;
  const newOrder = async (paymentStatus: string, method: string) => {
    const found = (await list({ status: 'PLACED', paymentStatus })).find(
      (o) => o.paymentMethod === method,
    );
    if (!found) throw new Error('no such order in the seed');
    return found;
  };

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('lists and searches every buyer’s orders', async () => {
    const all = await list();
    expect(new Set(all.map((o) => o.buyer.id)).size).toBe(2);
    const { orderNo, trxId } = await newOrder('PENDING', 'BKASH');
    expect(await list({ q: orderNo })).toHaveLength(1);
    expect(await list({ q: trxId?.slice(0, 4).toLowerCase() })).toHaveLength(1);
  });

  it('corrects a cash order and counts its total again, but not the items of a wallet one', async () => {
    const patch = async (id: string, data: unknown) =>
      (
        await apiRequest(
          { url: `/admin/orders/${id}`, method: 'PATCH', data },
          dataResponse(adminOrderDetailSchema),
          client,
        )
      ).data;
    const { id } = await newOrder('PENDING', 'CASH');
    const order = await patch(id, { note: 'সন্ধ্যায় দেবেন' });
    expect(toAdminUpdateOrderBody(draftOfOrder(order), order)).toEqual({});
    const item = order.items[0]!;
    const draft = draftOfOrder(order);
    const body = toAdminUpdateOrderBody(
      { ...draft, items: { ...draft.items, [item.productId]: item.quantity + 1 } },
      order,
    );
    const edited = await patch(id, body);
    expect(edited.total).toBe(order.total + item.unitPrice);
    expect(edited.history.at(-1)).toMatchObject({ fromStatus: 'PLACED', toStatus: 'PLACED' });

    const paid = await newOrder('PENDING', 'BKASH');
    await expect(
      patch(paid.id, { items: [{ productId: paid.items[0]!.productId, quantity: 1 }] }),
    ).rejects.toMatchObject({ code: 'ORDER_STATUS_CONFLICT' });
  });

  it('takes a cash order to the end: stock down, money in, buyer sees it', async () => {
    const order = await newOrder('PENDING', 'CASH');
    const stock = (await stockOf(order)) ?? 0;
    await post(order.id, 'confirm');
    expect(await stockOf(order)).toBe(stock - order.items[0]!.quantity);
    await expect(post(order.id, 'dispatch')).rejects.toMatchObject({
      code: 'ORDER_STATUS_CONFLICT',
    });
    await post(order.id, 'ready', { note: 'সন্ধ্যা ৭টার মধ্যে আসুন' });
    const done = await post(order.id, 'deliver');
    expect(done).toMatchObject({ status: 'DELIVERED', paymentStatus: 'PAID', actions: [] });
    expect(done.history.at(-1)?.changedBy?.name).toBe('নকল অ্যাডমিন');

    await signIn('01300000101');
    const { data } = await apiRequest(
      { url: `/orders/${order.id}` },
      dataResponse(orderDetailSchema),
      client,
    );
    expect(data.history.map((h) => h.note)).toContain('সন্ধ্যা ৭টার মধ্যে আসুন');
    // The buyer never sees the store; staff do.
    const raw = await client.get(`/orders/${order.id}`);
    expect(raw.data.data.items[0]).not.toHaveProperty('store');
    expect(done.items[0]?.store.nameBn).toBeTruthy();
  });

  it('confirms a wallet order only after the money is checked, and only with stock', async () => {
    const order = await newOrder('PENDING', 'BKASH');
    await expect(post(order.id, 'confirm')).rejects.toMatchObject({
      code: 'ORDER_PAYMENT_NOT_VERIFIED',
    });
    const checked = await post(order.id, 'payment', { decision: 'VERIFIED' });
    expect(checked).toMatchObject({ paymentStatus: 'PAID', status: 'PLACED' });
    expect(checked.paymentVerifiedBy?.name).toBe('নকল অ্যাডমিন');
    await expect(post(order.id, 'payment', { decision: 'VERIFIED' })).rejects.toMatchObject({
      code: 'ORDER_PAYMENT_ALREADY_REVIEWED',
    });
    await expect(post(order.id, 'confirm')).rejects.toMatchObject({ code: 'OUT_OF_STOCK' });
  });

  it('needs a reason to reject a payment', async () => {
    const order = await newOrder('PENDING', 'BKASH');
    await expect(post(order.id, 'payment', { decision: 'REJECTED' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    const body = { decision: 'REJECTED', note: 'টাকা আসেনি' };
    expect(await post(order.id, 'payment', body)).toMatchObject({ paymentStatus: 'FAILED' });
  });

  it('gives stock and money back when a confirmed order is cancelled', async () => {
    const [order] = await list({ status: 'CONFIRMED' });
    const stock = (await stockOf(order!)) ?? 0;
    const cancelled = await post(order!.id, 'cancel', { reason: 'স্টক নষ্ট' });
    expect(cancelled).toMatchObject({ status: 'CANCELLED', paymentStatus: 'REFUNDED' });
    expect(await stockOf(order!)).toBe(stock + order!.items[0]!.quantity);
  });

  it('counts the shop on the dashboard', async () => {
    const stats = async () =>
      (await apiRequest({ url: '/admin/stats' }, dataResponse(adminStatsSchema), client)).data.shop;
    const before = await stats();
    const order = await newOrder('PENDING', 'CASH');
    await post(order.id, 'confirm');
    expect(await stats()).toMatchObject({
      pendingOrders: before!.pendingOrders - 1,
      activeOrders: before!.activeOrders + 1,
      pendingPayments: 1,
    });
  });

  it('keeps everyone else out', async () => {
    await signIn('01300000101');
    await expect(list()).rejects.toMatchObject({ status: 403 });
  });
});
