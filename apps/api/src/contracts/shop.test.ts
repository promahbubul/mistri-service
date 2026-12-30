import { describe, expect, it } from 'vitest';

import {
  ACTIVE_ORDER_STATUSES,
  ADMIN_ONLY_UPLOAD_PURPOSES,
  API_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  DEFAULT_SHOP_DELIVERY_FEE,
  NOTIFICATION_RECIPIENTS,
  ORDER_ACTIONS,
  ORDER_ACTION_ROUTES,
  ORDER_ACTION_NOTIFICATIONS,
  ORDER_MAX_LINES,
  ORDER_STATUSES,
  ORDER_STOCK_TAKEN_STATUSES,
  PRODUCT_IMAGES_MAX,
  SHOP_ERROR_MESSAGES,
  UPLOAD_RULES,
  adminOrderDetailSchema,
  adminOrderSchema,
  adminStatsSchema,
  availableOrderActions,
  buildNotification,
  buildOrderNo,
  buildUploadKey,
  calculateOrderTotals,
  cancelOrderBodySchema,
  canResubmitOrderPayment,
  canReviewOrderPayment,
  canUploadPurpose,
  createOrderBodySchema,
  createProductBodySchema,
  listProductsQuerySchema,
  nextOrderStatus,
  orderNoteBodySchema,
  orderAuditAction,
  orderNoSchema,
  orderPaymentReady,
  orderSchema,
  paymentStatusAfterAction,
  productSchema,
  resubmitOrderPaymentBodySchema,
  reviewOrderPaymentBodySchema,
  updateProductBodySchema,
  uploadKeySchema,
  type CreateOrderBody,
  type OrderAction,
  type OrderStatus,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const ID = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const ID2 = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';
const ADMIN = '0193b3c4-5d6e-7f80-9a1b-2c3d4e5f6a7b';
const IMAGE = buildUploadKey('PRODUCT', ADMIN, ID);
const NOW = '2026-12-12T04:00:00.000Z';

describe('order number', () => {
  it('uses the Dhaka year and six digits', () => {
    expect(buildOrderNo(123, new Date('2026-06-01T00:00:00Z'))).toBe('O26-000123');
    // 31 Dec 20:00 UTC is already 1 Jan in Dhaka.
    expect(buildOrderNo(1, new Date('2026-12-31T20:00:00Z'))).toBe('O27-000001');
    expect(orderNoSchema.safeParse('O26-000123').success).toBe(true);
    expect(orderNoSchema.safeParse('B26-000123').success).toBe(false);
  });
});

describe('PRODUCT uploads', () => {
  it('are public images, uploaded by admins only', () => {
    expect(UPLOAD_RULES.PRODUCT).toMatchObject({ access: 'public', prefix: 'products' });
    expect(UPLOAD_RULES.PRODUCT.maxVideoBytes).toBeNull();
    expect(ADMIN_ONLY_UPLOAD_PURPOSES).toEqual(['PRODUCT', 'SKILL']);
    expect(canUploadPurpose('PRODUCT', 'ADMIN')).toBe(true);
    expect(canUploadPurpose('PRODUCT', 'CUSTOMER')).toBe(false);
    expect(canUploadPurpose('PRODUCT', 'WORKER')).toBe(false);
    expect(canUploadPurpose('AVATAR', 'CUSTOMER')).toBe(true);
    expect(uploadKeySchema.safeParse(IMAGE).success).toBe(true);
  });
});

describe('product bodies', () => {
  const product = {
    nameBn: 'সুইচ',
    price: 15_000,
    unit: 'PIECE',
    skillIds: [1],
    imageKeys: [IMAGE],
  };

  it('fills defaults on create', () => {
    expect(createProductBodySchema.parse(product)).toEqual({
      ...product,
      description: null,
      stock: 0,
      isActive: true,
      sortOrder: 0,
    });
  });

  it('takes an optional store and a whole-poisha cost price', () => {
    expect(createProductBodySchema.parse({ ...product, storeId: 3, costPrice: 900 })).toMatchObject(
      { storeId: 3, costPrice: 900 },
    );
    expect(createProductBodySchema.safeParse({ ...product, costPrice: 9.5 }).success).toBe(false);
    expect(createProductBodySchema.safeParse({ ...product, costPrice: -1 }).success).toBe(false);
    expect(createProductBodySchema.safeParse({ ...product, storeId: 0 }).success).toBe(false);
  });

  it('needs a price, a category and 1–5 distinct images', () => {
    expect(createProductBodySchema.safeParse({ ...product, price: 0 }).success).toBe(false);
    expect(createProductBodySchema.safeParse({ ...product, price: 10.5 }).success).toBe(false);
    expect(createProductBodySchema.safeParse({ ...product, skillIds: [] }).success).toBe(false);
    expect(createProductBodySchema.safeParse({ ...product, imageKeys: [] }).success).toBe(false);
    expect(
      createProductBodySchema.safeParse({ ...product, imageKeys: [IMAGE, IMAGE] }).success,
    ).toBe(false);
    const six = Array.from({ length: PRODUCT_IMAGES_MAX + 1 }, (_, i) =>
      buildUploadKey('PRODUCT', ADMIN, ID.replace(/.$/, String(i))),
    );
    expect(createProductBodySchema.safeParse({ ...product, imageKeys: six }).success).toBe(false);
    expect(createProductBodySchema.safeParse({ ...product, stock: -1 }).success).toBe(false);
  });

  it('turns a blank description into null', () => {
    expect(createProductBodySchema.parse({ ...product, description: '  ' }).description).toBeNull();
  });

  it('update needs at least one known field', () => {
    expect(updateProductBodySchema.safeParse({}).success).toBe(false);
    expect(updateProductBodySchema.safeParse({ hacked: true }).success).toBe(false);
    expect(updateProductBodySchema.parse({ stock: 12 })).toEqual({ stock: 12 });
  });

  it('list query reads booleans correctly', () => {
    expect(listProductsQuerySchema.parse({ inStock: 'false', skill: '3' })).toMatchObject({
      inStock: false,
      skill: 3,
      limit: 20,
    });
  });
});

describe('calculateOrderTotals', () => {
  const lines = [
    { unitPrice: 15_000, quantity: 2 },
    { unitPrice: 2_550, quantity: 3 },
  ];

  it('adds the fee only for home delivery', () => {
    expect(calculateOrderTotals(lines, 'HOME_DELIVERY', DEFAULT_SHOP_DELIVERY_FEE)).toEqual({
      lineTotals: [30_000, 7_650],
      subtotal: 37_650,
      deliveryFee: 5_000,
      total: 42_650,
    });
    expect(calculateOrderTotals(lines, 'PICKUP', DEFAULT_SHOP_DELIVERY_FEE).total).toBe(37_650);
  });
});

describe('createOrderBodySchema', () => {
  const pickupCash: CreateOrderBody = {
    items: [{ productId: ID, quantity: 2 }],
    deliveryMethod: 'PICKUP',
    phone: '01712345678',
    paymentMethod: 'CASH',
    expectedTotal: 30_000,
  };

  it('pickup with cash drops address, area and payment details', () => {
    expect(
      createOrderBodySchema.parse({
        ...pickupCash,
        address: 'ভুল ঠিকানা',
        areaId: 4,
        trxId: 'ABC123',
        senderAccount: '01712345678',
      }),
    ).toEqual({
      items: [{ productId: ID, quantity: 2 }],
      deliveryMethod: 'PICKUP',
      address: null,
      areaId: null,
      phone: '+8801712345678',
      note: null,
      paymentMethod: 'CASH',
      trxId: null,
      senderAccount: null,
      proofKey: null,
      expectedTotal: 30_000,
    });
  });

  it('home delivery needs an address and an area', () => {
    const home = { ...pickupCash, deliveryMethod: 'HOME_DELIVERY' as const };
    const result = createOrderBodySchema.safeParse(home);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join('.')).sort()).toEqual(['address', 'areaId']);
    expect(
      createOrderBodySchema.parse({ ...home, address: 'বাজার রোড, ফুলবাড়িয়া', areaId: 4 }),
    ).toMatchObject({ address: 'বাজার রোড, ফুলবাড়িয়া', areaId: 4 });
  });

  it('wallet payments need a TrxID and a valid sender number', () => {
    const bkash = { ...pickupCash, paymentMethod: 'BKASH' as const };
    expect(createOrderBodySchema.safeParse(bkash).success).toBe(false);
    expect(
      createOrderBodySchema.safeParse({ ...bkash, trxId: '9a7b6c5d', senderAccount: '123' })
        .success,
    ).toBe(false);
    expect(
      createOrderBodySchema.parse({ ...bkash, trxId: '9a7b6c5d', senderAccount: '017-1234-5678' }),
    ).toMatchObject({ trxId: '9A7B6C5D', senderAccount: '+8801712345678' });
    expect(
      createOrderBodySchema.parse({
        ...pickupCash,
        paymentMethod: 'ROCKET',
        trxId: 'R12345',
        senderAccount: '017123456789',
      }).senderAccount,
    ).toBe('017123456789');
  });

  it('refuses bank transfer, duplicate products, too many lines and bad quantities', () => {
    expect(
      createOrderBodySchema.safeParse({ ...pickupCash, paymentMethod: 'BANK_TRANSFER' }).success,
    ).toBe(false);
    expect(
      createOrderBodySchema.safeParse({
        ...pickupCash,
        items: [
          { productId: ID, quantity: 1 },
          { productId: ID, quantity: 1 },
        ],
      }).success,
    ).toBe(false);
    const many = Array.from({ length: ORDER_MAX_LINES + 1 }, (_, i) => ({
      productId: ID.replace(/..$/, String(i).padStart(2, '0')),
      quantity: 1,
    }));
    expect(createOrderBodySchema.safeParse({ ...pickupCash, items: many }).success).toBe(false);
    expect(
      createOrderBodySchema.safeParse({ ...pickupCash, items: [{ productId: ID, quantity: 0 }] })
        .success,
    ).toBe(false);
    expect(
      createOrderBodySchema.safeParse({ ...pickupCash, items: [{ productId: ID, quantity: 100 }] })
        .success,
    ).toBe(false);
    expect(
      createOrderBodySchema.safeParse({ ...pickupCash, expectedTotal: undefined }).success,
    ).toBe(false);
  });
});

describe('order state machine', () => {
  const pickup = { status: 'PLACED' as OrderStatus, deliveryMethod: 'PICKUP' as const };
  const home = { status: 'CONFIRMED' as OrderStatus, deliveryMethod: 'HOME_DELIVERY' as const };

  it('follows decision 0006 §8', () => {
    expect(nextOrderStatus(pickup, 'CONFIRM', 'ADMIN')).toBe('CONFIRMED');
    expect(nextOrderStatus(pickup, 'CONFIRM', 'BUYER')).toBeNull();
    expect(nextOrderStatus({ ...pickup, status: 'CONFIRMED' }, 'MARK_READY', 'ADMIN')).toBe(
      'READY_FOR_PICKUP',
    );
    expect(nextOrderStatus({ ...pickup, status: 'CONFIRMED' }, 'DISPATCH', 'ADMIN')).toBeNull();
    expect(nextOrderStatus(home, 'DISPATCH', 'ADMIN')).toBe('OUT_FOR_DELIVERY');
    expect(nextOrderStatus(home, 'MARK_READY', 'ADMIN')).toBeNull();
    expect(nextOrderStatus({ ...home, status: 'OUT_FOR_DELIVERY' }, 'DELIVER', 'ADMIN')).toBe(
      'DELIVERED',
    );
    expect(nextOrderStatus(home, 'DELIVER', 'ADMIN')).toBeNull();
  });

  it('the buyer may cancel only while PLACED, the admin until delivery', () => {
    expect(nextOrderStatus(pickup, 'CANCEL', 'BUYER')).toBe('CANCELLED');
    expect(nextOrderStatus(home, 'CANCEL', 'BUYER')).toBeNull();
    expect(nextOrderStatus(home, 'CANCEL', 'ADMIN')).toBe('CANCELLED');
    expect(nextOrderStatus({ ...home, status: 'DELIVERED' }, 'CANCEL', 'ADMIN')).toBeNull();
  });

  it('final states have no actions', () => {
    for (const status of ['DELIVERED', 'CANCELLED'] as const) {
      for (const actor of ['BUYER', 'ADMIN'] as const) {
        expect(
          availableOrderActions(
            { status, deliveryMethod: 'PICKUP', paymentMethod: 'CASH', paymentStatus: 'PAID' },
            actor,
          ),
        ).toEqual([]);
      }
    }
  });

  it('every status is reachable and the stock lists agree', () => {
    const reachable = new Set<OrderStatus>(['PLACED']);
    for (const action of ORDER_ACTIONS) {
      for (const status of ORDER_STATUSES) {
        for (const deliveryMethod of ['PICKUP', 'HOME_DELIVERY'] as const) {
          const to = nextOrderStatus({ status, deliveryMethod }, action, 'ADMIN');
          if (to) reachable.add(to);
        }
      }
    }
    expect([...reachable].sort()).toEqual([...ORDER_STATUSES].sort());
    expect(ACTIVE_ORDER_STATUSES).toEqual(['PLACED', ...ORDER_STOCK_TAKEN_STATUSES]);
  });
});

describe('payments on orders', () => {
  const placed = { status: 'PLACED' as const, deliveryMethod: 'PICKUP' as const };

  it('a wallet order is confirmed only after the payment is verified', () => {
    expect(orderPaymentReady({ paymentMethod: 'CASH', paymentStatus: 'PENDING' })).toBe(true);
    expect(orderPaymentReady({ paymentMethod: 'BKASH', paymentStatus: 'PENDING' })).toBe(false);
    expect(orderPaymentReady({ paymentMethod: 'BKASH', paymentStatus: 'PAID' })).toBe(true);
    expect(
      availableOrderActions(
        { ...placed, paymentMethod: 'NAGAD', paymentStatus: 'PENDING' },
        'ADMIN',
      ),
    ).toEqual(['CANCEL']);
    expect(
      availableOrderActions(
        { ...placed, paymentMethod: 'CASH', paymentStatus: 'PENDING' },
        'ADMIN',
      ),
    ).toEqual(['CONFIRM', 'CANCEL']);
  });

  it('cash is paid on delivery and a paid order is refunded on cancel', () => {
    const cash = { paymentMethod: 'CASH' as const, paymentStatus: 'PENDING' as const };
    const paid = { paymentMethod: 'BKASH' as const, paymentStatus: 'PAID' as const };
    expect(paymentStatusAfterAction('DELIVER', cash)).toBe('PAID');
    expect(paymentStatusAfterAction('DELIVER', paid)).toBeNull();
    expect(paymentStatusAfterAction('CANCEL', paid)).toBe('REFUNDED');
    expect(paymentStatusAfterAction('CANCEL', cash)).toBeNull();
    expect(paymentStatusAfterAction('CONFIRM', cash)).toBeNull();
  });

  it('review once while PLACED, resubmit after a rejection', () => {
    const pending = {
      ...placed,
      paymentMethod: 'BKASH' as const,
      paymentStatus: 'PENDING' as const,
    };
    expect(canReviewOrderPayment(pending)).toBe(true);
    expect(canReviewOrderPayment({ ...pending, paymentStatus: 'PAID' })).toBe(false);
    expect(canReviewOrderPayment({ ...pending, paymentMethod: 'CASH' })).toBe(false);
    expect(canReviewOrderPayment({ ...pending, status: 'CANCELLED' })).toBe(false);
    expect(canResubmitOrderPayment({ ...pending, paymentStatus: 'FAILED' })).toBe(true);
    expect(canResubmitOrderPayment(pending)).toBe(false);
  });

  it('bodies need a reason where the buyer will read one', () => {
    expect(cancelOrderBodySchema.safeParse({}).success).toBe(false);
    expect(cancelOrderBodySchema.safeParse({ reason: '  ' }).success).toBe(false);
    expect(cancelOrderBodySchema.safeParse({ reason: 'স্টক নেই' }).success).toBe(true);
    expect(orderNoteBodySchema.safeParse({}).success).toBe(true);
    expect(Object.values(ORDER_ACTION_ROUTES)).toEqual([
      'confirm',
      'ready',
      'dispatch',
      'deliver',
      'cancel',
    ]);
    expect(reviewOrderPaymentBodySchema.safeParse({ decision: 'REJECTED' }).success).toBe(false);
    expect(reviewOrderPaymentBodySchema.safeParse({ decision: 'VERIFIED' }).success).toBe(true);
    expect(
      resubmitOrderPaymentBodySchema.parse({
        paymentMethod: 'NAGAD',
        trxId: 'abc123',
        senderAccount: '01812345678',
      }),
    ).toEqual({
      paymentMethod: 'NAGAD',
      trxId: 'ABC123',
      senderAccount: '+8801812345678',
      proofKey: null,
    });
    expect(
      resubmitOrderPaymentBodySchema.safeParse({
        paymentMethod: 'CASH',
        trxId: 'abc123',
        senderAccount: '01812345678',
      }).success,
    ).toBe(false);
  });
});

describe('shop notifications, audit and errors', () => {
  it('every order action notifies the buyer', () => {
    for (const action of ORDER_ACTIONS) {
      expect(NOTIFICATION_RECIPIENTS[ORDER_ACTION_NOTIFICATIONS[action]]).toContain('BUYER');
    }
    expect(NOTIFICATION_RECIPIENTS.ORDER_PLACED).toEqual(['ADMINS']);
  });

  it('texts use the order number and read well without it', () => {
    expect(buildNotification('ORDER_PLACED', { orderNo: 'O26-000123', amount: 42_650 })).toEqual({
      title: 'শপে নতুন অর্ডার',
      body: 'অর্ডার O26-000123 এসেছে (৳৪২৬.৫০)। দেখে নিশ্চিত করুন।',
    });
    expect(buildNotification('ORDER_CANCELLED').body).toBe('অর্ডার বাতিল করা হয়েছে।');
    expect(buildNotification('ORDER_PAYMENT_REJECTED', { reason: 'TrxID মেলেনি' }).body).toBe(
      'অর্ডার-এর টাকা মেলানো যায়নি। কারণ: TrxID মেলেনি। সঠিক TrxID আবার দিন।',
    );
  });

  it('audit names follow ORDER_<action> and fit the column', () => {
    const order: OrderAction = 'MARK_READY';
    expect(orderAuditAction(order)).toBe('ORDER_MARK_READY');
    for (const action of ORDER_ACTIONS) expect(AUDIT_ACTIONS).toContain(orderAuditAction(action));
    expect(AUDIT_ACTIONS).toEqual(
      expect.arrayContaining(['PRODUCT_CREATED', 'PRODUCT_UPDATED', 'ORDER_PAYMENT_VERIFIED']),
    );
    for (const action of AUDIT_ACTIONS) expect(action.length).toBeLessThanOrEqual(50);
    expect(AUDIT_ENTITIES).toEqual(expect.arrayContaining(['Product', 'Order']));
  });

  it('every shop error code is registered and has Bangla text', () => {
    for (const [code, message] of Object.entries(SHOP_ERROR_MESSAGES)) {
      expect(API_ERROR_CODES).toContain(code);
      expect(message).toMatch(/[ঀ-৿]/);
    }
  });
});

describe('responses', () => {
  const order = {
    id: ID,
    orderNo: 'O26-000123',
    status: 'PLACED',
    deliveryMethod: 'PICKUP',
    address: null,
    area: null,
    phone: '+8801712345678',
    note: null,
    items: [
      {
        id: ID2,
        productId: ID,
        nameBn: 'সুইচ',
        unitPrice: 15_000,
        quantity: 2,
        lineTotal: 30_000,
        imageUrl: null,
      },
    ],
    subtotal: 30_000,
    deliveryFee: 0,
    total: 30_000,
    paymentMethod: 'CASH',
    paymentStatus: 'PENDING',
    trxId: null,
    senderAccount: null,
    cancelledReason: null,
    confirmedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    actions: ['CANCEL'],
  };

  it('parse an order and the admin detail', () => {
    expect(orderSchema.parse(order)).toEqual(order);
    const store = { id: 1, nameBn: 'নিজের দোকান', isOwn: true };
    expect(
      adminOrderDetailSchema.safeParse({
        ...order,
        items: order.items.map((item) => ({ ...item, store })),
        buyer: { id: ID2, name: 'রহিম', phone: '+8801712345678', role: 'WORKER' },
        proofUrl: null,
        paymentVerifiedBy: null,
        paymentVerifiedAt: null,
        history: [
          { fromStatus: null, toStatus: 'PLACED', note: null, createdAt: NOW, changedBy: null },
        ],
      }).success,
    ).toBe(true);
  });

  it('gives staff the store of each order line', () => {
    const admin = {
      ...order,
      buyer: { id: ID2, name: 'রহিম', phone: '+8801712345678', role: 'WORKER' },
      proofUrl: null,
      paymentVerifiedBy: null,
      paymentVerifiedAt: null,
    };
    expect(adminOrderSchema.safeParse(admin).success).toBe(false);
    const store = { id: 2, nameBn: 'রহিম হার্ডওয়্যার', isOwn: false };
    const parsed = adminOrderSchema.parse({
      ...admin,
      items: order.items.map((item) => ({ ...item, store })),
    });
    expect(parsed.items[0]?.store).toEqual(store);
  });

  it('a product never shows admin fields to the public', () => {
    const parsed = productSchema.parse({
      id: ID,
      nameBn: 'সুইচ',
      description: null,
      price: 15_000,
      unit: 'PIECE',
      stock: 3,
      images: [{ key: IMAGE, url: 'https://res.cloudinary.com/x/image/upload/a.jpg' }],
      skills: [],
      isActive: false,
      sortOrder: 2,
    });
    expect(parsed).not.toHaveProperty('isActive');
  });

  it('admin stats accept the shop block or its absence', () => {
    const base = {
      cards: {
        todayBookings: 0,
        pendingBookings: 0,
        activeBookings: 0,
        pendingWorkerApplications: 0,
        commissionDueTotal: 0,
        commissionCollectedThisMonth: 0,
        pendingSettlements: 0,
        openComplaints: 0,
      },
      charts: { bookingsPerDay: [], commissionPerMonth: [], bookingsBySkill: [] },
      generatedAt: NOW,
    };
    expect(adminStatsSchema.safeParse(base).success).toBe(true);
    const shop = {
      pendingOrders: 1,
      activeOrders: 2,
      pendingPayments: 1,
      salesThisMonth: 42_650,
      lowStockProducts: 3,
    };
    expect(adminStatsSchema.parse({ ...base, shop }).shop).toEqual(shop);
  });

  it('register as OpenAPI components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'post',
      path: '/orders',
      request: { body: { content: { 'application/json': { schema: createOrderBodySchema } } } },
      responses: {
        201: { description: 'Created', content: { 'application/json': { schema: orderSchema } } },
      },
    });
    registry.registerPath({
      method: 'post',
      path: '/admin/products',
      request: {
        body: { content: { 'application/json': { schema: createProductBodySchema } } },
      },
      responses: {
        201: { description: 'Created', content: { 'application/json': { schema: productSchema } } },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'CreateOrderBody',
        'Order',
        'OrderItem',
        'CreateProductBody',
        'Product',
      ]),
    );
  });
});
