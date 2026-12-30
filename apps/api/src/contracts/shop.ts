/**
 * Mistri Shop contract (Phase S, M15). Decision 0006: the platform is the only seller, product
 * categories are the skills, payment is manual (cash or a TrxID the admin checks).
 *
 * NOT checked here (apps/api must do it in the service):
 * - products: anyone may list and read ACTIVE products (no login). Admin routes see all.
 *   Every new imageKey is a PRODUCT upload of the calling admin (`isUploadKeyOwnedBy`); every
 *   skillId exists. Write `audit_logs` PRODUCT_CREATED / PRODUCT_UPDATED.
 * - POST /orders (CUSTOMER or WORKER; ADMIN gets 403), in one transaction:
 *   every product exists and is active, else 409 PRODUCT_UNAVAILABLE. Prices and names come from
 *   the database, never the client; each line also keeps the product's store and cost price
 *   (stores.ts). `calculateOrderTotals` with `app_settings.shop_delivery_fee`;
 *   when the result differs from `expectedTotal` → 409 ORDER_PRICE_CHANGED (the app reloads).
 *   Stock is NOT reserved here (0006 §9): low stock is only a warning in the app.
 *   Wallet payments: same method + TrxID never used before in `orders` or
 *   `commission_settlements`, else 409 TRX_ID_ALREADY_USED; proofKey is the buyer's PAYMENT_PROOF.
 *   orderNo from `counters` (`ORDER_NO_COUNTER`) with `buildOrderNo`, first order_status_logs
 *   row (null → PLACED), notify ADMINS with ORDER_PLACED.
 * - actions (`ORDER_ACTION_ROUTES`; the buyer has only POST /orders/:id/cancel): lock the row,
 *   `nextOrderStatus()` else 409 ORDER_STATUS_CONFLICT; CONFIRM also needs
 *   `orderPaymentReady()` else 409 ORDER_PAYMENT_NOT_VERIFIED. CONFIRM locks the product rows
 *   (SELECT … FOR UPDATE) and takes the stock, else 409 OUT_OF_STOCK; CANCEL from a status in
 *   `ORDER_STOCK_TAKEN_STATUSES` gives it back. Set confirmedAt / deliveredAt / cancelledAt and
 *   cancelledReason, `paymentStatusAfterAction()`, order_status_logs, audit_logs (admin), notify
 *   with ORDER_ACTION_NOTIFICATIONS.
 * - payment review (admin): `canReviewOrderPayment()` else 409 ORDER_PAYMENT_ALREADY_REVIEWED;
 *   VERIFIED → PAID + paymentVerifiedById/At, REJECTED → FAILED + notify ORDER_PAYMENT_REJECTED.
 *   The buyer may then send a new TrxID (`canResubmitOrderPayment()`), same TrxID rules.
 * - a buyer sees only their own orders (404 ORDER_NOT_FOUND otherwise); the buyer's phone and
 *   payment proof only in the admin view
 */
import { z } from 'zod';

import { areaSchema, catalogIdSchema, skillSchema } from './catalog.ts';
import {
  bdPhoneSchema,
  idSchema,
  paginationQuerySchema,
  poishaSchema,
  type ApiErrorCode,
} from './common.ts';
import {
  deliveryMethodSchema,
  orderStatusSchema,
  paymentStatusSchema,
  productUnitSchema,
  roleSchema,
  type DeliveryMethod,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from './enums.ts';
import {
  customerPaymentMethodSchema,
  isMobileWallet,
  MOBILE_WALLET_METHODS,
  SENDER_ACCOUNT_MAX_LENGTH,
  trxIdSchema,
  walletNumberSchema,
} from './payments.ts';
import { storeRefSchema } from './stores.ts';
import { uploadKeySchema } from './uploads.ts';

/** app_settings key for the one home delivery fee (poisha), seeded at ৳50. */
export const SHOP_DELIVERY_FEE_SETTING_KEY = 'shop_delivery_fee';
export const DEFAULT_SHOP_DELIVERY_FEE = 50 * 100;
/** counters.name for order numbers. */
export const ORDER_NO_COUNTER = 'order_no';

export const PRODUCT_NAME_MAX_LENGTH = 150;
export const PRODUCT_DESCRIPTION_MAX_LENGTH = 2000;
export const PRODUCT_IMAGES_MIN = 1;
export const PRODUCT_IMAGES_MAX = 5;
export const PRODUCT_SKILLS_MAX = 10;
/** ৳1,00,000 per unit and 1,00,000 units: typo guards, not business rules. */
export const PRODUCT_MAX_PRICE = 100_000 * 100;
export const PRODUCT_MAX_STOCK = 100_000;
/** The admin dashboard counts active products at or below this stock. */
export const LOW_STOCK_THRESHOLD = 5;

export const ORDER_MAX_LINES = 20;
export const ORDER_MAX_QUANTITY = 99;
export const ORDER_ADDRESS_MIN_LENGTH = 5;
export const ORDER_ADDRESS_MAX_LENGTH = 500;
export const ORDER_NOTE_MAX_LENGTH = 255;
export const ORDER_REASON_MAX_LENGTH = 255;

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });
/** `?inStock=true|false`. Not z.coerce.boolean(), which turns the string "false" into true. */
const booleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

// ── Order number ────────────────────────────────────────────────────────

/** `O` + two-digit year in Asia/Dhaka + six-digit counter, e.g. O26-000123. */
export function buildOrderNo(sequence: number, at: Date): string {
  const year = new Date(at.getTime() + DHAKA_OFFSET_MS).getUTCFullYear() % 100;
  return `O${String(year).padStart(2, '0')}-${String(sequence).padStart(6, '0')}`;
}

export const orderNoSchema = z
  .string()
  .regex(/^O\d{2}-\d{6}$/, 'সঠিক অর্ডার নম্বর নয়')
  .meta({ id: 'OrderNo', example: 'O26-000123' });

// ── Products ────────────────────────────────────────────────────────────

const productImageSchema = z.object({
  key: z.string(),
  url: z.url().meta({ description: 'Public CDN URL.' }),
});

/** What everyone sees (only active products). */
export const productSchema = z
  .object({
    id: idSchema,
    nameBn: z.string().meta({ example: 'ইলেকট্রিক তার ১.৫ মিমি' }),
    description: z.string().nullable(),
    price: poishaSchema.meta({ description: 'Per unit, poisha.' }),
    unit: productUnitSchema,
    stock: z.number().int().nonnegative(),
    images: z.array(productImageSchema).meta({ description: 'In display order.' }),
    skills: z.array(skillSchema),
  })
  .meta({ id: 'Product' });
export type Product = z.infer<typeof productSchema>;

export const adminProductSchema = productSchema
  .extend({
    store: storeRefSchema,
    costPrice: poishaSchema.nullable().optional().meta({
      description: 'What the store charges us, poisha. Only for ADMIN (absent for MANAGER).',
    }),
    isActive: z.boolean(),
    sortOrder: z.number().int(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .meta({ id: 'AdminProduct' });
export type AdminProduct = z.infer<typeof adminProductSchema>;

// ── GET /products, GET /admin/products ─────────────────────────────────

const productSearch = z.string().trim().min(1).max(100);

/** Sorted by sortOrder, then name. */
export const listProductsQuerySchema = paginationQuerySchema
  .extend({
    skill: catalogIdSchema.optional().meta({ description: 'Products of this work category.' }),
    q: productSearch.optional().meta({ description: 'Searches the Bangla name.' }),
    inStock: booleanQuery.optional().meta({ description: 'true = only stock > 0.' }),
  })
  .meta({ id: 'ListProductsQuery' });
export type ListProductsQuery = z.output<typeof listProductsQuerySchema>;

export const adminListProductsQuerySchema = listProductsQuerySchema
  .extend({
    isActive: booleanQuery.optional(),
    storeId: catalogIdSchema.optional().meta({ description: 'Products of this store.' }),
  })
  .meta({ id: 'AdminListProductsQuery' });
export type AdminListProductsQuery = z.output<typeof adminListProductsQuerySchema>;

// ── POST /admin/products, PATCH /admin/products/:id ─────────────────────

const uniqueList = <T>(items: readonly T[]) => new Set(items).size === items.length;

const productFields = {
  nameBn: z.string().trim().min(1, 'পণ্যের নাম লিখুন').max(PRODUCT_NAME_MAX_LENGTH, 'নাম অনেক লম্বা'),
  description: z
    .string()
    .trim()
    .max(PRODUCT_DESCRIPTION_MAX_LENGTH, 'বিবরণ অনেক লম্বা')
    .nullable()
    .transform((value) => (value === '' ? null : value)),
  price: poishaSchema
    .refine((value) => value > 0, 'দাম দিন')
    .refine((value) => value <= PRODUCT_MAX_PRICE, 'দাম অনেক বেশি'),
  costPrice: poishaSchema
    .refine((value) => value <= PRODUCT_MAX_PRICE, 'দাম অনেক বেশি')
    .nullable()
    .meta({ description: 'ADMIN only. null = not known.' }),
  storeId: catalogIdSchema,
  unit: productUnitSchema,
  stock: z
    .number()
    .int('স্টক পূর্ণসংখ্যা হতে হবে')
    .min(0, 'স্টক মাইনাস হতে পারে না')
    .max(PRODUCT_MAX_STOCK),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(10_000),
  skillIds: z
    .array(catalogIdSchema)
    .min(1, 'অন্তত একটা বিভাগ বাছুন')
    .max(PRODUCT_SKILLS_MAX)
    .refine(uniqueList, 'একই বিভাগ দুবার দেওয়া যাবে না'),
  imageKeys: z
    .array(uploadKeySchema)
    .min(PRODUCT_IMAGES_MIN, 'অন্তত একটা ছবি দিন')
    .max(PRODUCT_IMAGES_MAX, `সর্বোচ্চ ${PRODUCT_IMAGES_MAX}টা ছবি`)
    .refine(uniqueList, 'একই ছবি দুবার দেওয়া যাবে না')
    .meta({ description: 'PRODUCT upload keys, in display order. Replaces the whole list.' }),
};

export const createProductBodySchema = z
  .object({
    ...productFields,
    description: productFields.description.optional().default(null),
    costPrice: productFields.costPrice
      .optional()
      .meta({ description: 'Left out: none. ADMIN only.' }),
    storeId: productFields.storeId.optional().meta({ description: 'Left out: our own store.' }),
    stock: productFields.stock.default(0),
    isActive: productFields.isActive.default(true),
    sortOrder: productFields.sortOrder.default(0),
  })
  .meta({ id: 'CreateProductBody' });
export type CreateProductBody = z.input<typeof createProductBodySchema>;
export type CreateProductData = z.output<typeof createProductBodySchema>;

export const updateProductBodySchema = z
  .object(productFields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'অন্তত একটা তথ্য বদলান')
  .meta({ id: 'UpdateProductBody' });
export type UpdateProductBody = z.input<typeof updateProductBodySchema>;
export type UpdateProductData = z.output<typeof updateProductBodySchema>;

// ── Order totals ────────────────────────────────────────────────────────

export interface OrderLineInput {
  /** Poisha, from the database. */
  unitPrice: number;
  quantity: number;
}

export interface OrderTotals {
  lineTotals: number[];
  subtotal: number;
  deliveryFee: number;
  total: number;
}

/** Money for an order, all in poisha. PICKUP never pays the delivery fee. */
export function calculateOrderTotals(
  lines: readonly OrderLineInput[],
  deliveryMethod: DeliveryMethod,
  homeDeliveryFee: number,
): OrderTotals {
  const lineTotals = lines.map((line) => line.unitPrice * line.quantity);
  const subtotal = lineTotals.reduce((sum, value) => sum + value, 0);
  const deliveryFee = deliveryMethod === 'HOME_DELIVERY' ? homeDeliveryFee : 0;
  return { lineTotals, subtotal, deliveryFee, total: subtotal + deliveryFee };
}

// ── POST /orders (customer or worker) ───────────────────────────────────

const orderItemInputSchema = z.object({
  productId: idSchema,
  quantity: z
    .number()
    .int('পরিমাণ পূর্ণসংখ্যা হতে হবে')
    .min(1, 'পরিমাণ অন্তত ১')
    .max(ORDER_MAX_QUANTITY, `একবারে সর্বোচ্চ ${ORDER_MAX_QUANTITY}টা`),
});

const senderAccountSchema = z
  .string()
  .trim()
  .min(1, 'কোন নম্বর থেকে পাঠালেন লিখুন')
  .max(SENDER_ACCOUNT_MAX_LENGTH);

type WalletMethod = (typeof MOBILE_WALLET_METHODS)[number];

/** Normalises the wallet number (E.164 or Rocket's 12 digits) or reports the problem. */
function normaliseSender(method: WalletMethod, value: string, ctx: z.RefinementCtx) {
  const result = walletNumberSchema(method).safeParse(value);
  if (result.success) return result.data;
  ctx.addIssue({
    code: 'custom',
    path: ['senderAccount'],
    message: result.error.issues[0]?.message ?? 'সঠিক নম্বর দিন',
  });
  return z.NEVER;
}

export const createOrderBodySchema = z
  .object({
    items: z
      .array(orderItemInputSchema)
      .min(1, 'কার্টে অন্তত একটা পণ্য দিন')
      .max(ORDER_MAX_LINES, `একবারে সর্বোচ্চ ${ORDER_MAX_LINES} রকম পণ্য`)
      .refine(
        (items) => uniqueList(items.map((item) => item.productId)),
        'একই পণ্য দুবার দেওয়া যাবে না',
      ),
    deliveryMethod: deliveryMethodSchema,
    address: z
      .string()
      .trim()
      .max(ORDER_ADDRESS_MAX_LENGTH, 'ঠিকানা অনেক লম্বা')
      .optional()
      .meta({ description: 'Required for HOME_DELIVERY, ignored for PICKUP.' }),
    areaId: catalogIdSchema
      .optional()
      .meta({ description: 'Required for HOME_DELIVERY, ignored for PICKUP.' }),
    phone: bdPhoneSchema,
    note: z.string().trim().max(ORDER_NOTE_MAX_LENGTH, 'নোট অনেক লম্বা').optional(),
    paymentMethod: customerPaymentMethodSchema,
    trxId: trxIdSchema.optional().meta({ description: 'Required for BKASH / NAGAD / ROCKET.' }),
    senderAccount: senderAccountSchema
      .optional()
      .meta({ description: 'Required for BKASH / NAGAD / ROCKET.' }),
    proofKey: uploadKeySchema.optional().meta({ description: 'PAYMENT_PROOF upload key.' }),
    expectedTotal: poishaSchema.meta({
      description: 'The total the app showed; the api refuses with ORDER_PRICE_CHANGED if not.',
    }),
  })
  .transform((body, ctx) => {
    const home = body.deliveryMethod === 'HOME_DELIVERY';
    const address = home ? (body.address ?? '') : '';
    if (home && address.length < ORDER_ADDRESS_MIN_LENGTH) {
      ctx.addIssue({ code: 'custom', path: ['address'], message: 'পুরো ঠিকানা লিখুন' });
    }
    if (home && body.areaId === undefined) {
      ctx.addIssue({ code: 'custom', path: ['areaId'], message: 'এলাকা বাছুন' });
    }

    const wallet = body.paymentMethod !== 'CASH';
    if (wallet && !body.trxId) {
      ctx.addIssue({ code: 'custom', path: ['trxId'], message: 'TrxID দিন' });
    }
    if (wallet && !body.senderAccount) {
      ctx.addIssue({
        code: 'custom',
        path: ['senderAccount'],
        message: 'কোন নম্বর থেকে পাঠালেন লিখুন',
      });
    }
    const senderAccount =
      wallet && body.senderAccount
        ? normaliseSender(body.paymentMethod as WalletMethod, body.senderAccount, ctx)
        : null;

    return {
      items: body.items,
      deliveryMethod: body.deliveryMethod,
      address: home ? address : null,
      areaId: home ? (body.areaId ?? null) : null,
      phone: body.phone,
      note: body.note ? body.note : null,
      paymentMethod: body.paymentMethod,
      trxId: wallet ? (body.trxId ?? null) : null,
      senderAccount,
      proofKey: wallet ? (body.proofKey ?? null) : null,
      expectedTotal: body.expectedTotal,
    };
  })
  .meta({ id: 'CreateOrderBody' });
export type CreateOrderBody = z.input<typeof createOrderBodySchema>;
export type CreateOrderData = z.output<typeof createOrderBodySchema>;

// ── Order state machine (0006 §8) ───────────────────────────────────────

export const ORDER_ACTIONS = ['CONFIRM', 'MARK_READY', 'DISPATCH', 'DELIVER', 'CANCEL'] as const;
export type OrderAction = (typeof ORDER_ACTIONS)[number];
export const orderActionSchema = z.enum(ORDER_ACTIONS).meta({ id: 'OrderAction' });

/** BUYER = the customer or worker who placed the order. */
export type OrderActor = 'BUYER' | 'ADMIN';

export interface OrderTransition {
  action: OrderAction;
  from: readonly OrderStatus[];
  to: OrderStatus;
  actors: readonly OrderActor[];
  /** Only for this delivery method; undefined = both. */
  deliveryMethod?: DeliveryMethod;
}

/** The whole order state machine. Anything not listed here is refused. */
export const ORDER_TRANSITIONS: readonly OrderTransition[] = [
  { action: 'CONFIRM', from: ['PLACED'], to: 'CONFIRMED', actors: ['ADMIN'] },
  {
    action: 'MARK_READY',
    from: ['CONFIRMED'],
    to: 'READY_FOR_PICKUP',
    actors: ['ADMIN'],
    deliveryMethod: 'PICKUP',
  },
  {
    action: 'DISPATCH',
    from: ['CONFIRMED'],
    to: 'OUT_FOR_DELIVERY',
    actors: ['ADMIN'],
    deliveryMethod: 'HOME_DELIVERY',
  },
  {
    action: 'DELIVER',
    from: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'],
    to: 'DELIVERED',
    actors: ['ADMIN'],
  },
  { action: 'CANCEL', from: ['PLACED'], to: 'CANCELLED', actors: ['BUYER', 'ADMIN'] },
  {
    action: 'CANCEL',
    from: ['CONFIRMED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'],
    to: 'CANCELLED',
    actors: ['ADMIN'],
  },
];

export const FINAL_ORDER_STATUSES: readonly OrderStatus[] = ['DELIVERED', 'CANCELLED'];
/** Orders in these states hold their stock; cancelling one gives the stock back. */
export const ORDER_STOCK_TAKEN_STATUSES: readonly OrderStatus[] = [
  'CONFIRMED',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
];
/** Waiting for the admin: placed, or confirmed and on the way. */
export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  'PLACED',
  ...ORDER_STOCK_TAKEN_STATUSES,
];

export interface OrderState {
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
}

export interface EditableOrderFields {
  /** phone and note */
  contact: boolean;
  /** address and areaId, only for HOME_DELIVERY */
  address: boolean;
  /** quantities of the products in the order */
  items: boolean;
}

/**
 * What the admin may correct. Quantities change the total, so only before CONFIRM takes the stock
 * and only for cash: a wallet payment was sent for the old total.
 */
export function editableOrderFields(order: {
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
}): EditableOrderFields {
  const open = order.status !== 'DELIVERED' && order.status !== 'CANCELLED';
  return {
    contact: open,
    address: open && order.deliveryMethod === 'HOME_DELIVERY',
    items: order.status === 'PLACED' && order.paymentMethod === 'CASH',
  };
}

/** Admin: PATCH /admin/orders/:id. `items` is the whole new list; a product left out is removed. */
export const adminUpdateOrderBodySchema = z
  .object({
    phone: bdPhoneSchema.optional(),
    note: z
      .string()
      .trim()
      .max(ORDER_NOTE_MAX_LENGTH, 'নোট অনেক লম্বা')
      .transform((value) => value || null)
      .optional(),
    address: z
      .string()
      .trim()
      .min(ORDER_ADDRESS_MIN_LENGTH, 'পুরো ঠিকানা লিখুন')
      .max(ORDER_ADDRESS_MAX_LENGTH, 'ঠিকানা অনেক লম্বা')
      .optional(),
    areaId: catalogIdSchema.optional(),
    items: z
      .array(orderItemInputSchema)
      .min(1, 'অন্তত একটা পণ্য রাখুন')
      .max(ORDER_MAX_LINES)
      .refine(
        (items) => uniqueList(items.map((item) => item.productId)),
        'একই পণ্য দুবার দেওয়া যাবে না',
      )
      .optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), 'কিছু একটা বদলান')
  .meta({ id: 'AdminUpdateOrderBody', description: 'See editableOrderFields().' });
export type AdminUpdateOrderBody = z.input<typeof adminUpdateOrderBodySchema>;
export type AdminUpdateOrderData = z.output<typeof adminUpdateOrderBodySchema>;

export interface OrderPaymentState {
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
}

/** The next status if `actor` may take `action`, otherwise null (→ 409 ORDER_STATUS_CONFLICT). */
export function nextOrderStatus(
  order: OrderState,
  action: OrderAction,
  actor: OrderActor,
): OrderStatus | null {
  const transition = ORDER_TRANSITIONS.find(
    (t) =>
      t.action === action &&
      t.from.includes(order.status) &&
      t.actors.includes(actor) &&
      (t.deliveryMethod === undefined || t.deliveryMethod === order.deliveryMethod),
  );
  return transition ? transition.to : null;
}

/** Cash is paid on delivery; money sent by wallet must be checked (PAID) before CONFIRM. */
export function orderPaymentReady(order: OrderPaymentState): boolean {
  return order.paymentMethod === 'CASH' || order.paymentStatus === 'PAID';
}

/** Actions `actor` may take now, in table order (for buttons). CONFIRM waits for the payment. */
export function availableOrderActions(
  order: OrderState & OrderPaymentState,
  actor: OrderActor,
): OrderAction[] {
  const actions = ORDER_ACTIONS.filter(
    (action) => nextOrderStatus(order, action, actor) !== null,
  ).filter((action) => action !== 'CONFIRM' || orderPaymentReady(order));
  return [...new Set(actions)];
}

/**
 * Payment status after an action, or null when it stays. Cash is PAID on delivery; a paid order
 * that is cancelled is REFUNDED (the admin returns the money by hand, 0006).
 */
export function paymentStatusAfterAction(
  action: OrderAction,
  order: OrderPaymentState,
): PaymentStatus | null {
  if (action === 'DELIVER' && order.paymentMethod === 'CASH') return 'PAID';
  if (action === 'CANCEL' && order.paymentStatus === 'PAID') return 'REFUNDED';
  return null;
}

/** An admin can check a wallet payment once, while the order is still PLACED. */
export function canReviewOrderPayment(order: OrderState & OrderPaymentState): boolean {
  return (
    order.status === 'PLACED' && order.paymentMethod !== 'CASH' && order.paymentStatus === 'PENDING'
  );
}

/** After a rejected TrxID the buyer may send a new one while the order is PLACED. */
export function canResubmitOrderPayment(order: OrderState & OrderPaymentState): boolean {
  return (
    order.status === 'PLACED' &&
    isMobileWallet(order.paymentMethod) &&
    order.paymentStatus === 'FAILED'
  );
}

// ── POST /admin/orders/:id/<confirm|ready|dispatch|deliver|cancel>, POST /orders/:id/cancel ──

/** Path segment for each action (one route per action, like bookings). */
export const ORDER_ACTION_ROUTES: Record<OrderAction, string> = {
  CONFIRM: 'confirm',
  MARK_READY: 'ready',
  DISPATCH: 'dispatch',
  DELIVER: 'deliver',
  CANCEL: 'cancel',
};

/** confirm, ready, dispatch, deliver: an optional note for order_status_logs. */
export const orderNoteBodySchema = z
  .object({ note: z.string().trim().max(ORDER_REASON_MAX_LENGTH, 'নোট অনেক লম্বা').optional() })
  .meta({ id: 'OrderNoteBody' });
export type OrderNoteBody = z.infer<typeof orderNoteBodySchema>;

/** cancel (buyer or admin): the reason is shown to the buyer. */
export const cancelOrderBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, 'বাতিলের কারণ লিখুন')
      .max(ORDER_REASON_MAX_LENGTH, 'কারণ অনেক লম্বা'),
  })
  .meta({ id: 'CancelOrderBody' });
export type CancelOrderBody = z.infer<typeof cancelOrderBodySchema>;

// ── POST /admin/orders/:id/payment (admin check), POST /orders/:id/payment (new TrxID) ─────

export const reviewOrderPaymentBodySchema = z
  .object({
    decision: z.enum(['VERIFIED', 'REJECTED']),
    note: z.string().trim().max(ORDER_REASON_MAX_LENGTH).optional(),
  })
  .refine((body) => body.decision === 'VERIFIED' || (body.note ?? '') !== '', {
    path: ['note'],
    message: 'কেন মেলেনি লিখুন',
  })
  .meta({ id: 'ReviewOrderPaymentBody' });
export type ReviewOrderPaymentBody = z.infer<typeof reviewOrderPaymentBodySchema>;

/** A new TrxID after the admin rejected the first one. The wallet may change, cash may not. */
export const resubmitOrderPaymentBodySchema = z
  .object({
    paymentMethod: z.enum(MOBILE_WALLET_METHODS),
    trxId: trxIdSchema,
    senderAccount: senderAccountSchema,
    proofKey: uploadKeySchema.optional().meta({ description: 'PAYMENT_PROOF upload key.' }),
  })
  .transform((body, ctx) => ({
    ...body,
    senderAccount: normaliseSender(body.paymentMethod, body.senderAccount, ctx),
    proofKey: body.proofKey ?? null,
  }))
  .meta({ id: 'ResubmitOrderPaymentBody' });
export type ResubmitOrderPaymentBody = z.input<typeof resubmitOrderPaymentBodySchema>;
export type ResubmitOrderPaymentData = z.output<typeof resubmitOrderPaymentBodySchema>;

// ── Order responses ─────────────────────────────────────────────────────

export const orderItemSchema = z
  .object({
    id: idSchema,
    productId: idSchema,
    nameBn: z.string().meta({ description: 'Copied at order time.' }),
    unitPrice: poishaSchema.meta({ description: 'Copied at order time.' }),
    quantity: z.number().int().positive(),
    lineTotal: poishaSchema,
    imageUrl: z.url().nullable().meta({ description: "The product's first image now." }),
  })
  .meta({ id: 'OrderItem' });
export type OrderItem = z.infer<typeof orderItemSchema>;

export const orderSchema = z
  .object({
    id: idSchema,
    orderNo: orderNoSchema,
    status: orderStatusSchema,
    deliveryMethod: deliveryMethodSchema,
    address: z.string().nullable(),
    area: areaSchema.nullable(),
    phone: z.string().meta({ description: 'Contact phone given for this order (E.164).' }),
    note: z.string().nullable(),
    items: z.array(orderItemSchema),
    subtotal: poishaSchema,
    deliveryFee: poishaSchema,
    total: poishaSchema,
    paymentMethod: customerPaymentMethodSchema,
    paymentStatus: paymentStatusSchema,
    trxId: z.string().nullable(),
    senderAccount: z.string().nullable(),
    cancelledReason: z.string().nullable(),
    confirmedAt: timestampSchema.nullable(),
    deliveredAt: timestampSchema.nullable(),
    cancelledAt: timestampSchema.nullable(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
    actions: z
      .array(orderActionSchema)
      .meta({ description: 'What the caller may do now (`availableOrderActions`).' }),
  })
  .meta({ id: 'Order' });
export type Order = z.infer<typeof orderSchema>;

export const orderStatusLogSchema = z
  .object({
    fromStatus: orderStatusSchema.nullable(),
    toStatus: orderStatusSchema,
    note: z.string().nullable(),
    createdAt: timestampSchema,
  })
  .meta({ id: 'OrderStatusLog' });
export type OrderStatusLog = z.infer<typeof orderStatusLogSchema>;

/** GET /orders/:id: the order with its history, oldest first. */
export const orderDetailSchema = orderSchema
  .extend({ history: z.array(orderStatusLogSchema) })
  .meta({ id: 'OrderDetail' });
export type OrderDetail = z.infer<typeof orderDetailSchema>;

/** An order line as staff see it: also the store it was sold from (customers never see it). */
export const adminOrderItemSchema = orderItemSchema
  .extend({ store: storeRefSchema.meta({ description: 'Copied at order time.' }) })
  .meta({ id: 'AdminOrderItem' });
export type AdminOrderItem = z.infer<typeof adminOrderItemSchema>;

export const adminOrderSchema = orderSchema
  .extend({
    items: z.array(adminOrderItemSchema),
    buyer: z.object({
      id: idSchema,
      name: z.string().nullable(),
      phone: z.string(),
      role: roleSchema,
    }),
    proofUrl: z.url().nullable().meta({ description: 'Short-lived link (private file).' }),
    paymentVerifiedBy: z.object({ id: idSchema, name: z.string().nullable() }).nullable(),
    paymentVerifiedAt: timestampSchema.nullable(),
  })
  .meta({ id: 'AdminOrder' });
export type AdminOrder = z.infer<typeof adminOrderSchema>;

export const adminOrderDetailSchema = adminOrderSchema
  .extend({
    history: z.array(
      orderStatusLogSchema.extend({
        changedBy: z.object({ id: idSchema, name: z.string().nullable() }).nullable(),
      }),
    ),
  })
  .meta({ id: 'AdminOrderDetail' });
export type AdminOrderDetail = z.infer<typeof adminOrderDetailSchema>;

// ── GET /orders (own), GET /admin/orders ────────────────────────────────

export const listOrdersQuerySchema = paginationQuerySchema
  .extend({ status: orderStatusSchema.optional() })
  .meta({ id: 'ListOrdersQuery' });
export type ListOrdersQuery = z.output<typeof listOrdersQuerySchema>;

export const adminListOrdersQuerySchema = paginationQuerySchema
  .extend({
    status: orderStatusSchema.optional(),
    paymentStatus: paymentStatusSchema.optional(),
    deliveryMethod: deliveryMethodSchema.optional(),
    buyerId: idSchema.optional(),
    q: z
      .string()
      .trim()
      .min(1)
      .max(30)
      .optional()
      .meta({ description: 'Order number or the start of a TrxID.' }),
    from: timestampSchema.optional().meta({ description: 'createdAt ≥ from' }),
    to: timestampSchema.optional().meta({ description: 'createdAt < to' }),
  })
  .refine((query) => !query.from || !query.to || Date.parse(query.from) < Date.parse(query.to), {
    path: ['to'],
    message: 'শেষের তারিখ শুরুর পরে হতে হবে',
  })
  .meta({ id: 'AdminListOrdersQuery' });
export type AdminListOrdersQuery = z.output<typeof adminListOrdersQuerySchema>;

// ── GET /shop/settings (public), PATCH /admin/shop/settings ──────────────────────────────────────────────────

/** What the cart needs to show the total before ordering. */
export const shopSettingsSchema = z
  .object({ homeDeliveryFee: poishaSchema })
  .meta({ id: 'ShopSettings' });
export type ShopSettings = z.infer<typeof shopSettingsSchema>;

export const updateShopSettingsBodySchema = z
  .object({
    homeDeliveryFee: poishaSchema.refine((value) => value <= 100_000, 'চার্জ অনেক বেশি'),
  })
  .meta({ id: 'UpdateShopSettingsBody' });
export type UpdateShopSettingsBody = z.infer<typeof updateShopSettingsBodySchema>;

// ── Messages ────────────────────────────────────────────────────────────

/** Bangla `error.message` for the shop error codes. */
export const SHOP_ERROR_MESSAGES = {
  PRODUCT_NOT_FOUND: 'পণ্যটি পাওয়া যায়নি',
  PRODUCT_UNAVAILABLE: 'কার্টের একটা পণ্য এখন বিক্রি হচ্ছে না। কার্ট দেখে আবার চেষ্টা করুন',
  ORDER_NOT_FOUND: 'অর্ডারটি পাওয়া যায়নি',
  ORDER_STATUS_CONFLICT: 'এই অর্ডারের অবস্থা এখন এভাবে বদলানো যাবে না',
  ORDER_PRICE_CHANGED: 'দাম বা ডেলিভারি চার্জ বদলেছে। নতুন মোট দেখে আবার অর্ডার দিন',
  ORDER_PAYMENT_NOT_VERIFIED: 'টাকা যাচাই না হওয়া পর্যন্ত অর্ডার নিশ্চিত করা যাবে না',
  ORDER_PAYMENT_ALREADY_REVIEWED: 'এই পেমেন্ট আগেই যাচাই করা হয়েছে',
  OUT_OF_STOCK: 'একটা পণ্যের স্টক যথেষ্ট নেই',
} as const satisfies Partial<Record<ApiErrorCode, string>>;
