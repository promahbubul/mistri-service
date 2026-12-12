import { createOrderBodySchema, ORDER_MAX_LINES } from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';
import { MOCK_PRODUCTS } from '@/mocks/shop';

import { shopApi } from './api';
import {
  addItem,
  cartTotals,
  hasUnavailable,
  isShort,
  quoteKey,
  readCart,
  setQuantity,
  type CartItem,
  type CartLine,
} from './cart';
import { checkoutSchema, emptyCheckout, toOrderBody, type CheckoutValues } from './checkout';

const wire = MOCK_PRODUCTS[0]!;
const lowStock = MOCK_PRODUCTS[4]!;
const line = (product: typeof wire, quantity: number): CartLine => ({
  item: { productId: product.id, nameBn: product.nameBn, quantity },
  product,
});

describe('cart', () => {
  it('adds to the line that is there, up to the most one order allows', () => {
    const once = addItem([], wire, 20)!;
    expect(once).toEqual([{ productId: wire.id, nameBn: wire.nameBn, quantity: 20 }]);
    expect(addItem(once, wire, 5)).toEqual([{ ...once[0], quantity: 25 }]);
    expect(addItem(once, wire, 95)).toEqual([{ ...once[0], quantity: 99 }]);
    expect(setQuantity(once, wire.id, 0)[0]!.quantity).toBe(1);
  });

  it('refuses one product too many, but still changes a full cart', () => {
    const full: CartItem[] = Array.from({ length: ORDER_MAX_LINES }, (_, i) => ({
      productId: String(i),
      nameBn: 'x',
      quantity: 1,
    }));
    expect(addItem(full, wire, 1)).toBeNull();
    expect(addItem(full, { id: '0', nameBn: 'x' }, 1)![0]!.quantity).toBe(2);
  });

  it('starts empty when the stored cart is broken', () => {
    expect(readCart(undefined)).toEqual([]);
    expect(readCart({ items: [{ productId: 'a', nameBn: 'x', quantity: -1 }] })).toEqual([]);
    const items = [{ productId: 'a', nameBn: 'x', quantity: 2 }];
    expect(readCart({ items })).toEqual(items);
  });

  it('counts only what is on sale, and the fee only for home delivery', () => {
    const gone: CartLine = { ...line(wire, 1), product: null };
    const lines = [line(wire, 20), line(lowStock, 4), gone];
    expect(cartTotals(lines, 'PICKUP', 5000).total).toBe(20 * 3500 + 4 * 22000);
    expect(cartTotals(lines, 'HOME_DELIVERY', 5000).total).toBe(20 * 3500 + 4 * 22000 + 5000);
    expect(hasUnavailable(lines)).toBe(true);
    expect(lines.map(isShort)).toEqual([false, true, false]);
  });

  it('gives a new quote when a price, a quantity or the fee changes', () => {
    const quote = quoteKey([line(wire, 2)], 5000);
    expect(quoteKey([line({ ...wire, stock: 1 }, 2)], 5000)).toBe(quote);
    expect(quoteKey([line({ ...wire, price: 3600 }, 2)], 5000)).not.toBe(quote);
    expect(quoteKey([line(wire, 3)], 5000)).not.toBe(quote);
    expect(quoteKey([line(wire, 2)], 6000)).not.toBe(quote);
  });
});

const home: CheckoutValues = {
  ...emptyCheckout('০১৩০০০০০১০১'),
  deliveryMethod: 'HOME_DELIVERY',
  areaId: 2,
  address: 'কলেজ রোড, বাড়ি ৫',
  paymentMethod: 'BKASH',
  trxId: '9a7b6c5d4e',
  senderAccount: '০১৩০০০০০১০১',
};
const problems = (values: CheckoutValues) =>
  (checkoutSchema.safeParse(values).error?.issues ?? []).map((issue) => issue.path[0]).sort();

describe('checkout form', () => {
  it('accepts a good order and turns it into a body the api accepts', () => {
    expect(problems(home)).toEqual([]);
    const order = { items: [{ productId: wire.id, quantity: 2 }], expectedTotal: 12000 };
    expect(createOrderBodySchema.parse(toOrderBody(home, order))).toMatchObject({
      phone: '+8801300000101',
      areaId: 2,
      trxId: '9A7B6C5D4E',
      senderAccount: '+8801300000101',
    });
  });

  it('shows every problem at once', () => {
    expect(problems(emptyCheckout(''))).toEqual(['deliveryMethod', 'paymentMethod', 'phone']);
    expect(
      problems({
        ...home,
        phone: '123',
        areaId: null,
        address: '',
        trxId: '',
        senderAccount: '',
        note: 'ক'.repeat(300),
      }),
    ).toEqual(['address', 'areaId', 'note', 'phone', 'senderAccount', 'trxId']);
  });

  it('sends no address for a pickup and no TrxID for cash', () => {
    const body = toOrderBody(
      { ...home, deliveryMethod: 'PICKUP', paymentMethod: 'CASH' },
      { items: [], expectedTotal: 0 },
    );
    expect(body).not.toHaveProperty('address');
    expect(body).not.toHaveProperty('areaId');
    expect(body).not.toHaveProperty('trxId');
  });
});

describe('POST /orders (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const signIn = (phone: string) =>
    apiClient.post('/auth/login', { phone, password: MOCK_PASSWORD });
  beforeAll(() => {
    // The browser's relative address means nothing in Node.
    apiClient.defaults.baseURL = BASE;
    server.listen({ onUnhandledFrame: 'error' });
  });
  beforeEach(() => signIn('01300000101'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  const order = async (change: Partial<CheckoutValues> = {}, wrongBy = 0) => {
    const { homeDeliveryFee } = await shopApi.settings();
    const values = { ...home, ...change };
    const { total } = cartTotals([line(wire, 20)], values.deliveryMethod!, homeDeliveryFee);
    return shopApi.createOrder(
      toOrderBody(values, {
        items: [{ productId: wire.id, quantity: 20 }],
        expectedTotal: total + wrongBy,
      }),
    );
  };

  it('takes an order with the total the cart showed', async () => {
    const placed = await order();
    expect(placed.orderNo).toMatch(/^O\d{2}-000009$/);
    expect(placed).toMatchObject({ status: 'PLACED', subtotal: 70000, total: 75000 });
    await signIn('01300000102');
    const pickup = await order({ deliveryMethod: 'PICKUP', paymentMethod: 'CASH' });
    expect(pickup).toMatchObject({ total: 70000, deliveryFee: 0, trxId: null, address: null });
  });

  it('refuses an old total and a TrxID used before', async () => {
    await expect(order({}, -100)).rejects.toMatchObject({ code: 'ORDER_PRICE_CHANGED' });
    await order();
    await expect(order()).rejects.toMatchObject({ code: 'TRX_ID_ALREADY_USED' });
  });

  it('refuses an admin', async () => {
    await signIn('01300000100');
    await expect(order()).rejects.toMatchObject({ status: 403 });
  });
});
