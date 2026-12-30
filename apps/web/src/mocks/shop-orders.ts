/**
 * Fake orders for the mock API: the buyer's routes (POST/GET /orders, one order, cancel, a new
 * TrxID) with the rules written in src/contracts shop.ts. The admin's routes on the same orders are
 * in admin-orders.ts. The seed has orders in every status.
 */
import {
  buildOrderNo,
  cancelOrderBodySchema,
  canResubmitOrderPayment,
  calculateOrderTotals,
  createOrderBodySchema,
  dataResponse,
  isUploadKeyOwnedBy,
  listOrdersQuerySchema,
  nextOrderStatus,
  orderDetailSchema,
  orderSchema,
  paginatedResponse,
  paymentStatusAfterAction,
  resubmitOrderPaymentBodySchema,
  SHOP_ERROR_MESSAGES,
  availableOrderActions,
  type AdminOrderDetail,
  type AdminProduct,
  type AuthUser,
  type OrderDetail,
  type OrderStatus,
  type PaymentMethod,
} from '@/contracts';

import { badUploadKey, fail, ok, page, validationError, type MockResult } from './bookings';
import { MOCK_AREAS } from './catalog-data';
import type { MoneyStore } from './commissions';
import { MOCK_PRODUCTS, MOCK_SHOP_SETTINGS } from './shop';

/** An order as the admin sees it; the buyer's schemas leave the rest out. */
export interface StoredOrder extends Omit<AdminOrderDetail, 'actions' | 'proofUrl'> {
  proofKey: string | null;
}

const buyerOf = ({ id, name, phone, role }: AuthUser) => ({ id, name, phone, role });

// ── Seed ────────────────────────────────────────────────────────────────

const HOUR = 60 * 60 * 1000;

interface SeedOrder {
  buyer: AuthUser;
  /** [index in MOCK_PRODUCTS, quantity] */
  items: [number, number][];
  home: boolean;
  payment: Pick<OrderDetail, 'paymentMethod' | 'paymentStatus'> & { trxId?: string };
  /** Every status the order went through, the first one placed `hoursAgo`; 20 hours between them. */
  steps: OrderStatus[];
  hoursAgo: number;
  cancelledReason?: string;
}

function seeded(seed: SeedOrder, index: number): StoredOrder {
  const start = Date.now() - seed.hoursAgo * HOUR;
  const at = (step: number) => new Date(start + step * 20 * HOUR).toISOString();
  const timeOf = (status: OrderStatus) => {
    const step = seed.steps.indexOf(status);
    return step < 0 ? null : at(step);
  };
  const lines = seed.items.map(([product, quantity]) => ({
    product: MOCK_PRODUCTS[product]!,
    quantity,
  }));
  const deliveryMethod = seed.home ? 'HOME_DELIVERY' : 'PICKUP';
  const { lineTotals, ...totals } = calculateOrderTotals(
    lines.map(({ product, quantity }) => ({ unitPrice: product.price, quantity })),
    deliveryMethod,
    MOCK_SHOP_SETTINGS.homeDeliveryFee,
  );
  const id = (kind: number, n = 0) =>
    `0193b3c4-0000-7000-8000-0000000${kind}${String(index + 1).padStart(2, '0')}${String(n).padStart(2, '0')}`;
  return {
    id: id(1),
    buyer: buyerOf(seed.buyer),
    orderNo: buildOrderNo(index + 1, new Date(start)),
    status: seed.steps.at(-1) ?? 'PLACED',
    deliveryMethod,
    address: seed.home ? 'কলেজ রোড, বাড়ি ৫' : null,
    area: seed.home ? (MOCK_AREAS[1] ?? null) : null,
    phone: seed.buyer.phone,
    note: null,
    items: lines.map(({ product, quantity }, i) => ({
      id: id(2, i),
      productId: product.id,
      nameBn: product.nameBn,
      unitPrice: product.price,
      quantity,
      lineTotal: lineTotals[i] ?? 0,
      imageUrl: product.images[0]?.url ?? null,
      store: product.store,
    })),
    ...totals,
    paymentMethod: seed.payment.paymentMethod,
    paymentStatus: seed.payment.paymentStatus,
    trxId: seed.payment.trxId ?? null,
    senderAccount: seed.payment.trxId ? seed.buyer.phone : null,
    proofKey: null,
    paymentVerifiedBy: null,
    paymentVerifiedAt: null,
    cancelledReason: seed.cancelledReason ?? null,
    confirmedAt: timeOf('CONFIRMED'),
    deliveredAt: timeOf('DELIVERED'),
    cancelledAt: timeOf('CANCELLED'),
    createdAt: at(0),
    updatedAt: at(seed.steps.length - 1),
    history: seed.steps.map((status, i) => ({
      fromStatus: seed.steps[i - 1] ?? null,
      toStatus: status,
      note: status === 'CANCELLED' ? (seed.cancelledReason ?? null) : null,
      createdAt: at(i),
      changedBy: null,
    })),
  };
}

/** Orders of the customer in every status (one with a rejected TrxID), and one of the worker. */
export function seedOrders(customer: AuthUser, worker: AuthUser): StoredOrder[] {
  const seeds: SeedOrder[] = [
    {
      buyer: customer,
      items: [
        [0, 20],
        [2, 4],
        [3, 2],
      ],
      home: true,
      payment: { paymentMethod: 'CASH', paymentStatus: 'PAID' },
      steps: ['PLACED', 'CONFIRMED', 'OUT_FOR_DELIVERY', 'DELIVERED'],
      hoursAgo: 480,
    },
    {
      buyer: worker,
      items: [[0, 50]],
      home: false,
      payment: { paymentMethod: 'CASH', paymentStatus: 'PAID' },
      steps: ['PLACED', 'CONFIRMED', 'READY_FOR_PICKUP', 'DELIVERED'],
      hoursAgo: 400,
    },
    {
      buyer: customer,
      items: [[14, 2]],
      home: true,
      payment: { paymentMethod: 'BKASH', paymentStatus: 'REFUNDED', trxId: 'SH2R4T6Y8U' },
      steps: ['PLACED', 'CONFIRMED', 'CANCELLED'],
      hoursAgo: 300,
      cancelledReason: 'রঙের বালতি দোকানে ফুটো পাওয়া গেছে, এখন আর স্টক নেই।',
    },
    {
      buyer: customer,
      items: [
        [7, 1],
        [8, 2],
      ],
      home: true,
      payment: { paymentMethod: 'NAGAD', paymentStatus: 'PAID', trxId: 'SH3N5M7K9J' },
      steps: ['PLACED', 'CONFIRMED', 'OUT_FOR_DELIVERY'],
      hoursAgo: 60,
    },
    {
      buyer: customer,
      items: [[11, 1]],
      home: false,
      payment: { paymentMethod: 'CASH', paymentStatus: 'PENDING' },
      steps: ['PLACED', 'CONFIRMED', 'READY_FOR_PICKUP'],
      hoursAgo: 50,
    },
    {
      buyer: customer,
      items: [[12, 2]],
      home: true,
      payment: { paymentMethod: 'BKASH', paymentStatus: 'PAID', trxId: 'SH4B6V8C2X' },
      steps: ['PLACED', 'CONFIRMED'],
      hoursAgo: 30,
    },
    {
      buyer: customer,
      items: [
        [3, 3],
        [4, 1],
      ],
      home: true,
      payment: { paymentMethod: 'BKASH', paymentStatus: 'FAILED', trxId: 'SH5Q7W9E3R' },
      steps: ['PLACED'],
      hoursAgo: 8,
    },
    {
      buyer: customer,
      items: [[2, 2]],
      home: false,
      payment: { paymentMethod: 'CASH', paymentStatus: 'PENDING' },
      steps: ['PLACED'],
      hoursAgo: 3,
    },
    {
      // More than the stock: the admin can check the money, but must refill before confirming.
      buyer: worker,
      items: [[4, 5]],
      home: true,
      payment: { paymentMethod: 'BKASH', paymentStatus: 'PENDING', trxId: 'SH6A8S0D2F' },
      steps: ['PLACED'],
      hoursAgo: 1,
    },
  ];
  return seeds.map(seeded).reverse();
}

// ── Rules ───────────────────────────────────────────────────────────────

/** One transfer pays for one thing. A rejected TrxID never matched any money, so it is free. */
function trxIdTaken(
  method: PaymentMethod,
  trxId: string,
  orders: StoredOrder[],
  money: MoneyStore,
): boolean {
  return (
    orders.some(
      (o) => o.trxId === trxId && o.paymentMethod === method && o.paymentStatus !== 'FAILED',
    ) ||
    money.settlements.some(
      (s) => s.trxId === trxId && s.method === method && s.status !== 'REJECTED',
    )
  );
}

const TRX_ID_TAKEN = () => fail(409, 'TRX_ID_ALREADY_USED', 'এই TrxID আগেই ব্যবহার হয়েছে');

const detail = (order: StoredOrder, status = 200) =>
  ok(
    dataResponse(orderDetailSchema),
    { data: { ...order, actions: availableOrderActions(order, 'BUYER') } },
    status,
  );

function createOrder(
  body: unknown,
  buyer: AuthUser,
  orders: StoredOrder[],
  money: MoneyStore,
  products: readonly AdminProduct[],
): MockResult {
  const parsed = createOrderBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const data = parsed.data;

  const lines = data.items.flatMap(({ productId, quantity }) => {
    const product = products.find((p) => p.id === productId && p.isActive);
    return product ? [{ product, quantity }] : [];
  });
  if (lines.length < data.items.length) {
    return fail(409, 'PRODUCT_UNAVAILABLE', SHOP_ERROR_MESSAGES.PRODUCT_UNAVAILABLE);
  }
  const { lineTotals, ...totals } = calculateOrderTotals(
    lines.map(({ product, quantity }) => ({ unitPrice: product.price, quantity })),
    data.deliveryMethod,
    MOCK_SHOP_SETTINGS.homeDeliveryFee,
  );
  if (totals.total !== data.expectedTotal) {
    return fail(409, 'ORDER_PRICE_CHANGED', SHOP_ERROR_MESSAGES.ORDER_PRICE_CHANGED);
  }
  if (data.trxId !== null && trxIdTaken(data.paymentMethod, data.trxId, orders, money)) {
    return TRX_ID_TAKEN();
  }
  if (data.proofKey && !isUploadKeyOwnedBy(data.proofKey, 'PAYMENT_PROOF', buyer.id)) {
    return badUploadKey(['proofKey'], data.proofKey);
  }

  const now = new Date();
  const order: StoredOrder = {
    id: crypto.randomUUID(),
    buyer: buyerOf(buyer),
    orderNo: buildOrderNo(orders.length + 1, now),
    status: 'PLACED',
    deliveryMethod: data.deliveryMethod,
    address: data.address,
    area: MOCK_AREAS.find((area) => area.id === data.areaId) ?? null,
    phone: data.phone,
    note: data.note,
    items: lines.map(({ product, quantity }, i) => ({
      id: crypto.randomUUID(),
      productId: product.id,
      nameBn: product.nameBn,
      unitPrice: product.price,
      quantity,
      lineTotal: lineTotals[i] ?? 0,
      imageUrl: product.images[0]?.url ?? null,
      store: product.store,
    })),
    ...totals,
    paymentMethod: data.paymentMethod,
    paymentStatus: 'PENDING',
    trxId: data.trxId,
    senderAccount: data.senderAccount,
    proofKey: data.proofKey,
    paymentVerifiedBy: null,
    paymentVerifiedAt: null,
    cancelledReason: null,
    confirmedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    history: [
      {
        fromStatus: null,
        toStatus: 'PLACED',
        note: null,
        createdAt: now.toISOString(),
        changedBy: buyerOf(buyer),
      },
    ],
  };
  orders.unshift(order);
  return detail(order, 201);
}

const STATUS_CONFLICT = () =>
  fail(409, 'ORDER_STATUS_CONFLICT', SHOP_ERROR_MESSAGES.ORDER_STATUS_CONFLICT);

function cancel(order: StoredOrder, body: unknown): MockResult {
  const parsed = cancelOrderBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const to = nextOrderStatus(order, 'CANCEL', 'BUYER');
  if (!to) return STATUS_CONFLICT();
  const { reason } = parsed.data;
  const now = new Date().toISOString();
  Object.assign(order, {
    status: to,
    paymentStatus: paymentStatusAfterAction('CANCEL', order) ?? order.paymentStatus,
    cancelledReason: reason,
    cancelledAt: now,
    updatedAt: now,
    history: [
      ...order.history,
      {
        fromStatus: order.status,
        toStatus: to,
        note: reason,
        createdAt: now,
        changedBy: order.buyer,
      },
    ],
  });
  return detail(order);
}

function resubmitPayment(
  order: StoredOrder,
  body: unknown,
  orders: StoredOrder[],
  money: MoneyStore,
): MockResult {
  const parsed = resubmitOrderPaymentBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { data } = parsed;
  if (data.proofKey && !isUploadKeyOwnedBy(data.proofKey, 'PAYMENT_PROOF', order.buyer.id)) {
    return badUploadKey(['proofKey'], data.proofKey);
  }
  if (!canResubmitOrderPayment(order)) return STATUS_CONFLICT();
  if (trxIdTaken(data.paymentMethod, data.trxId, orders, money)) return TRX_ID_TAKEN();
  Object.assign(order, data, { paymentStatus: 'PENDING', updatedAt: new Date().toISOString() });
  return detail(order);
}

// ── Routes ──────────────────────────────────────────────────────────────

const ORDER_PATH = /^\/orders\/([0-9a-f-]{36})(?:\/(cancel|payment))?$/;

/** Every /orders route of a buyer (customer or worker). */
export function orderRoute(
  method: string,
  path: string,
  body: unknown,
  query: Record<string, string>,
  buyer: AuthUser,
  orders: StoredOrder[],
  money: MoneyStore,
  products: readonly AdminProduct[],
): MockResult {
  if (buyer.role === 'ADMIN') return fail(403, 'FORBIDDEN', 'অ্যাডমিনের নিজের অর্ডার নেই');
  if (path === '/orders') {
    if (method === 'POST') return createOrder(body, buyer, orders, money, products);
    const parsed = listOrdersQuerySchema.safeParse(query);
    if (!parsed.success) return validationError(parsed.error.issues);
    const { status } = parsed.data;
    const mine = orders
      .filter((o) => o.buyer.id === buyer.id && (!status || o.status === status))
      .map((o) => ({ ...o, actions: availableOrderActions(o, 'BUYER') }));
    return ok(paginatedResponse(orderSchema), page(mine, parsed.data));
  }
  const match = ORDER_PATH.exec(path);
  const order = orders.find((o) => o.id === match?.[1] && o.buyer.id === buyer.id);
  if (!order) return fail(404, 'ORDER_NOT_FOUND', SHOP_ERROR_MESSAGES.ORDER_NOT_FOUND);
  if (method === 'GET') return detail(order);
  return match?.[2] === 'cancel'
    ? cancel(order, body)
    : resubmitPayment(order, body, orders, money);
}
