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
 */
import { z } from 'zod';

import { catalogIdSchema } from './catalog.ts';
import { bdPhoneSchema, type ApiErrorCode } from './common.ts';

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

export const STORE_ERROR_MESSAGES = {
  STORE_NOT_FOUND: 'দোকানটি পাওয়া যায়নি',
  STORE_NAME_TAKEN: 'এই নামে আগেই একটা দোকান আছে',
  STORE_IN_USE: 'এই দোকানের পণ্য বা অর্ডার আছে, তাই মোছা যাবে না। চাইলে বন্ধ রাখুন।',
  OWN_STORE_LOCKED: 'নিজের দোকান মোছা বা বন্ধ করা যায় না',
} as const satisfies Partial<Record<ApiErrorCode, string>>;
