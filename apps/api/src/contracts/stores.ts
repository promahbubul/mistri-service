/**
 * Stores the shop's products come from (ours and other shops). Not a marketplace: stores never
 * log in, staff only note which store each product is from. Each order line keeps the store and
 * cost price it had when ordered, so later edits never change past sales or profit.
 *
 * NOT checked here (apps/api must do it in the service):
 * - /admin/stores is for staff (ADMIN and MANAGER). Names are unique (409 STORE_NAME_TAKEN).
 *   Write audit_logs STORE_CREATED / STORE_UPDATED / STORE_DELETED.
 * - our own store (`isOwn`) is made by the migration and can be neither deleted nor switched off;
 *   a store with products or order lines cannot be deleted (409 STORE_IN_USE), switch it off.
 * - products: `storeId` must be an existing, active store (400 at body.storeId); when left out on
 *   create, the product is ours. `costPrice` is for ADMIN only: a MANAGER who sends it gets 403,
 *   and products reach a MANAGER without it.
 * - customers and workers never see the store or the cost price.
 * - GET /admin/stores/sales is ADMIN only. It counts the lines of DELIVERED orders whose
 *   `deliveredAt` falls in the Dhaka days `from`..`to` (`dhakaDayRangeToUtc()`), using each
 *   line's saved store and cost price. The delivery fee is not part of any figure. A line with no
 *   cost price counts in `quantity` and `revenue` and in `unpricedQuantity`, never in `cost` or
 *   `profit`. `payable` (what we owe the store) is `cost` for other stores and 0 for our own.
 */
import { z } from 'zod';

import { catalogIdSchema } from './catalog.ts';
import { bdPhoneSchema, idSchema, poishaSchema, type ApiErrorCode } from './common.ts';
import { checkReportRange } from './reports.ts';
import { dhakaDateSchema } from './worker-dashboard.ts';

export const STORE_NAME_MAX_LENGTH = 100;
export const STORE_OWNER_MAX_LENGTH = 100;
export const STORE_ADDRESS_MAX_LENGTH = 255;
export const STORE_NOTE_MAX_LENGTH = 255;

const timestampSchema = z.iso.datetime();

/** Where a product comes from, as products and order lines show it to staff. */
export const storeRefSchema = z
  .object({
    id: catalogIdSchema,
    nameBn: z.string().meta({ example: 'নিজের দোকান' }),
    isOwn: z.boolean().meta({ description: 'Our own shop.' }),
  })
  .meta({ id: 'StoreRef' });
export type StoreRef = z.infer<typeof storeRefSchema>;

export const storeSchema = storeRefSchema
  .extend({
    ownerName: z.string().nullable(),
    phone: z.string().nullable().meta({ description: 'E.164.' }),
    address: z.string().nullable(),
    note: z.string().nullable(),
    isActive: z.boolean(),
    productCount: z.number().int().nonnegative(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .meta({ id: 'Store' });
export type Store = z.infer<typeof storeSchema>;

// ── GET /admin/stores ──────────────────────────────────────────────────

/** Few stores, so no paging: ours first, then by name. */
export const adminListStoresQuerySchema = z
  .object({
    isActive: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .meta({ id: 'AdminListStoresQuery' });
export type AdminListStoresQuery = z.output<typeof adminListStoresQuerySchema>;

// ── POST /admin/stores, PATCH /admin/stores/:id ─────────────────────────

/** Blank text means "not given". */
const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .trim()
    .max(max, tooLong)
    .nullable()
    .transform((value) => (value === '' || value === null ? null : value));

const storeFields = {
  nameBn: z.string().trim().min(1, 'দোকানের নাম লিখুন').max(STORE_NAME_MAX_LENGTH, 'নাম অনেক লম্বা'),
  ownerName: optionalText(STORE_OWNER_MAX_LENGTH, 'নাম অনেক লম্বা'),
  phone: z
    .union([z.literal(''), bdPhoneSchema])
    .nullable()
    .transform((value) => (value === '' || value === null ? null : value)),
  address: optionalText(STORE_ADDRESS_MAX_LENGTH, 'ঠিকানা অনেক লম্বা'),
  note: optionalText(STORE_NOTE_MAX_LENGTH, 'নোট অনেক লম্বা'),
  isActive: z.boolean(),
};

export const createStoreBodySchema = z
  .object({
    nameBn: storeFields.nameBn,
    ownerName: storeFields.ownerName.optional().default(null),
    phone: storeFields.phone.optional().default(null),
    address: storeFields.address.optional().default(null),
    note: storeFields.note.optional().default(null),
    isActive: storeFields.isActive.default(true),
  })
  .meta({ id: 'CreateStoreBody' });
export type CreateStoreBody = z.input<typeof createStoreBodySchema>;
export type CreateStoreData = z.output<typeof createStoreBodySchema>;

export const updateStoreBodySchema = z
  .object(storeFields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'অন্তত একটা তথ্য বদলান')
  .meta({ id: 'UpdateStoreBody' });
export type UpdateStoreBody = z.input<typeof updateStoreBodySchema>;
export type UpdateStoreData = z.output<typeof updateStoreBodySchema>;

// ── GET /admin/stores/sales ─────────────────────────────────────────────

export const storeSalesQuerySchema = z
  .object({
    from: dhakaDateSchema,
    to: dhakaDateSchema,
    storeId: catalogIdSchema.optional().meta({ description: 'Only this store.' }),
  })
  .superRefine(checkReportRange)
  .meta({ id: 'StoreSalesQuery' });
export type StoreSalesQuery = z.output<typeof storeSalesQuerySchema>;

/** Sums over order lines. Money in poisha. */
export const salesFiguresSchema = z
  .object({
    quantity: z.number().int().nonnegative().meta({ description: 'Units sold.' }),
    revenue: poishaSchema.meta({ description: 'Sum of line totals (no delivery fee).' }),
    cost: poishaSchema.meta({ description: 'Cost of the lines that have a cost price.' }),
    profit: z
      .number()
      .int()
      .meta({ description: 'Revenue minus cost, lines with a cost price only. May be < 0.' }),
    unpricedQuantity: z
      .number()
      .int()
      .nonnegative()
      .meta({ description: 'Units sold with no cost price: not in cost or profit.' }),
  })
  .meta({ id: 'SalesFigures' });
export type SalesFigures = z.infer<typeof salesFiguresSchema>;

export const storeSalesRowSchema = salesFiguresSchema
  .extend({
    store: storeRefSchema,
    payable: poishaSchema.meta({ description: 'What we owe this store: 0 for our own.' }),
  })
  .meta({ id: 'StoreSalesRow' });
export type StoreSalesRow = z.infer<typeof storeSalesRowSchema>;

/** One product as sold from one store (a product moved to another store has two rows). */
export const productSalesRowSchema = salesFiguresSchema
  .extend({
    productId: idSchema,
    nameBn: z.string().meta({ description: 'The product name today.' }),
    store: storeRefSchema,
  })
  .meta({ id: 'ProductSalesRow' });
export type ProductSalesRow = z.infer<typeof productSalesRowSchema>;

export const storeSalesSchema = z
  .object({
    totals: salesFiguresSchema.extend({ payable: poishaSchema }),
    stores: z.array(storeSalesRowSchema).meta({ description: 'Ours first, then by revenue.' }),
    products: z.array(productSalesRowSchema).meta({ description: 'Most revenue first.' }),
  })
  .meta({ id: 'StoreSales' });
export type StoreSales = z.infer<typeof storeSalesSchema>;

export const STORE_ERROR_MESSAGES = {
  STORE_NOT_FOUND: 'দোকানটি পাওয়া যায়নি',
  STORE_NAME_TAKEN: 'এই নামে আগেই একটা দোকান আছে',
  STORE_IN_USE: 'এই দোকানের পণ্য বা অর্ডার আছে, তাই মোছা যাবে না। চাইলে বন্ধ রাখুন।',
  OWN_STORE_LOCKED: 'নিজের দোকান মোছা বা বন্ধ করা যায় না',
} as const satisfies Partial<Record<ApiErrorCode, string>>;
