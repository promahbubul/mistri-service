import { resubmitOrderPaymentBodySchema } from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { shopApi } from './api';
import {
  itemsText,
  mayNeedRefund,
  orderHint,
  paymentText,
  resubmitSchema,
  toResubmitBody,
  type ResubmitValues,
} from './orders';

const good: ResubmitValues = {
  paymentMethod: 'BKASH',
  trxId: 'nw1a2b3c4d',
  senderAccount: '০১৩০০০০০১০১',
  proof: null,
};
const problems = (values: ResubmitValues) =>
  (resubmitSchema.safeParse(values).error?.issues ?? []).map((issue) => issue.path[0]).sort();

describe('order texts', () => {
  it('names two products and counts the rest', () => {
    const item = { id: '', productId: '', unitPrice: 0, lineTotal: 0, imageUrl: null };
    const items = ['তার', 'সুইচ', 'বাল্ব'].map((nameBn, i) => ({
      ...item,
      nameBn,
      quantity: i + 1,
    }));
    expect(itemsText(items.slice(0, 1))).toBe('তার × ১');
    expect(itemsText(items)).toBe('তার × ১, সুইচ × ২ আর ১ রকম পণ্য');
  });

  it('never says that unpaid cash is waiting for a check', () => {
    expect(paymentText({ paymentMethod: 'CASH', paymentStatus: 'PENDING' })).toBe('নগদ টাকা');
    expect(paymentText({ paymentMethod: 'BKASH', paymentStatus: 'PENDING' })).toBe(
      'বিকাশ · অপেক্ষমাণ',
    );
  });

  it('asks for cash only from those who pay cash, and leaves a rejected TrxID to its form', () => {
    const order = {
      status: 'READY_FOR_PICKUP',
      deliveryMethod: 'PICKUP',
      paymentMethod: 'CASH',
      paymentStatus: 'PENDING',
      total: 13000,
    } as const;
    expect(orderHint(order)).toContain('৳১৩০');
    const paid = { ...order, paymentMethod: 'BKASH', paymentStatus: 'PAID' } as const;
    expect(orderHint(paid)).not.toContain('৳');
    expect(orderHint({ ...paid, status: 'PLACED', paymentStatus: 'FAILED' })).toBeNull();
    expect(mayNeedRefund({ status: 'CANCELLED', paymentMethod: 'BKASH' })).toBe(true);
    expect(mayNeedRefund({ status: 'CANCELLED', paymentMethod: 'CASH' })).toBe(false);
  });
});

describe('new TrxID form', () => {
  it('turns Bangla digits into a body the api accepts', () => {
    expect(problems(good)).toEqual([]);
    expect(resubmitOrderPaymentBodySchema.parse(toResubmitBody(good))).toMatchObject({
      trxId: 'NW1A2B3C4D',
      senderAccount: '+8801300000101',
    });
  });

  it('shows both problems at once, and knows that Rocket numbers are longer', () => {
    const bad = { ...good, trxId: '', senderAccount: '12' };
    expect(problems(bad)).toEqual(['senderAccount', 'trxId']);
    expect(problems({ ...good, paymentMethod: 'ROCKET' })).toEqual(['senderAccount']);
  });

  it('finds the field in the path the real api sends', () => {
    const error = new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: '',
      details: [{ path: 'body.trxId', message: 'ভুল' }],
    });
    expect(error.fieldErrors()).toEqual({ trxId: 'ভুল' });
  });
});

describe('my orders (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const signIn = (phone: string) =>
    apiClient.post('/auth/login', { phone, password: MOCK_PASSWORD });
  beforeAll(() => {
    apiClient.defaults.baseURL = BASE;
    server.listen({ onUnhandledFrame: 'error' });
  });
  beforeEach(() => signIn('01300000101'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  const all = async () => (await shopApi.orders(undefined, undefined)).data;
  const rejected = async () => (await all()).find((o) => o.paymentStatus === 'FAILED')!;

  it('lists only my orders, page by page and by status', async () => {
    const mine = await all();
    expect(mine).toHaveLength(7);
    const first = await shopApi.orders(undefined, undefined, 5);
    const rest = await shopApi.orders(undefined, first.meta.nextCursor!, 5);
    expect([...first.data, ...rest.data].map((o) => o.id)).toEqual(mine.map((o) => o.id));
    expect(rest.meta.nextCursor).toBeNull();
    const placed = await shopApi.orders('PLACED', undefined);
    expect(placed.data.map((o) => o.status)).toEqual(['PLACED', 'PLACED']);

    await signIn('01300000102');
    expect(await all()).toHaveLength(2);
    await expect(shopApi.order(mine[0]!.id)).rejects.toMatchObject({ status: 404 });
  });

  it('cancels until the admin confirms, with a reason', async () => {
    const order = (await all())[0]!;
    const empty = shopApi.cancelOrder(order.id, { reason: ' ' });
    await expect(empty).rejects.toMatchObject({ status: 400 });
    const cancelled = await shopApi.cancelOrder(order.id, { reason: 'ভুল জিনিস' });
    expect(cancelled).toMatchObject({
      status: 'CANCELLED',
      cancelledReason: 'ভুল জিনিস',
      actions: [],
    });
    expect(cancelled.history.at(-1)).toMatchObject({ fromStatus: 'PLACED', note: 'ভুল জিনিস' });

    const confirmed = (await shopApi.orders('CONFIRMED', undefined)).data[0]!;
    expect(confirmed.actions).toEqual([]);
    const late = shopApi.cancelOrder(confirmed.id, { reason: 'x' });
    await expect(late).rejects.toMatchObject({ code: 'ORDER_STATUS_CONFLICT' });
  });

  it('takes a new TrxID once, after a rejection', async () => {
    const order = await rejected();
    const body = toResubmitBody(good);
    // SH4B6V8C2X paid for another bKash order.
    const used = shopApi.resubmitPayment(order.id, { ...body, trxId: 'SH4B6V8C2X' });
    await expect(used).rejects.toMatchObject({ code: 'TRX_ID_ALREADY_USED' });
    expect(await shopApi.resubmitPayment(order.id, body)).toMatchObject({
      paymentStatus: 'PENDING',
      trxId: 'NW1A2B3C4D',
    });
    const again = shopApi.resubmitPayment(order.id, body);
    await expect(again).rejects.toMatchObject({ code: 'ORDER_STATUS_CONFLICT' });
  });

  it('lets a rejected TrxID be sent again: it never matched any money', async () => {
    const order = await rejected();
    const body = { ...toResubmitBody(good), trxId: order.trxId! };
    expect(await shopApi.resubmitPayment(order.id, body)).toMatchObject({
      paymentStatus: 'PENDING',
    });
  });
});
