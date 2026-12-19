/**
 * Manual payments contract (Phase F, docs/decisions/0004-manual-payments.md).
 * Customers pay the worker directly; workers pay the platform's commission to a
 * bKash/Nagad/Rocket/bank account and submit the TrxID for an admin to verify.
 */
import { z } from 'zod';

import { bdPhoneSchema, idSchema, paginationQuerySchema, poishaSchema } from './common.ts';
import { settlementStatusSchema, type PaymentMethod } from './enums.ts';
import { uploadKeySchema } from './uploads.ts';

/** How a customer may pay the worker (recorded in `payments`). No bank transfer here. */
export const CUSTOMER_PAYMENT_METHODS = [
  'CASH',
  'BKASH',
  'NAGAD',
  'ROCKET',
] as const satisfies readonly PaymentMethod[];
export const customerPaymentMethodSchema = z
  .enum(CUSTOMER_PAYMENT_METHODS)
  .meta({ id: 'CustomerPaymentMethod' });

/** How a worker may pay commission to the platform. Never cash, so every payment has a TrxID. */
export const SETTLEMENT_METHODS = [
  'BKASH',
  'NAGAD',
  'ROCKET',
  'BANK_TRANSFER',
] as const satisfies readonly PaymentMethod[];
export type SettlementMethod = (typeof SETTLEMENT_METHODS)[number];
export const settlementMethodSchema = z.enum(SETTLEMENT_METHODS).meta({ id: 'SettlementMethod' });

/** Methods where the sender account is a mobile wallet number. */
export const MOBILE_WALLET_METHODS = [
  'BKASH',
  'NAGAD',
  'ROCKET',
] as const satisfies readonly PaymentMethod[];
export const isMobileWallet = (method: PaymentMethod) =>
  (MOBILE_WALLET_METHODS as readonly PaymentMethod[]).includes(method);

/** Matches the `trx_id` / `sender_account` columns (VARCHAR(64)). */
export const TRX_ID_MAX_LENGTH = 64;
export const SENDER_ACCOUNT_MAX_LENGTH = 64;
/** Most commissions one settlement may cover. */
export const SETTLEMENT_MAX_COMMISSIONS = 100;

/** bKash/Nagad TrxIDs and bank references: letters, digits and dashes, stored upper-case. */
export const trxIdSchema = z
  .string()
  .trim()
  .min(4, 'সঠিক TrxID দিন')
  .max(TRX_ID_MAX_LENGTH, 'TrxID অনেক লম্বা')
  .regex(/^[A-Za-z0-9-]+$/, 'TrxID-তে শুধু ইংরেজি অক্ষর আর সংখ্যা থাকবে')
  .transform((value) => value.toUpperCase())
  .meta({ id: 'TrxId', example: '9A7B6C5D4E' });

// ── Rocket number: 11-digit mobile number + 1 check digit ───────────────
const ROCKET_NUMBER = /^01[3-9]\d{9}$/;
const rocketNumberSchema = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(ROCKET_NUMBER, 'সঠিক রকেট নম্বর দিন (১২ সংখ্যা)'));

/** Schema for a wallet sender number: Rocket has 12 digits, bKash/Nagad are mobile numbers (E.164). */
export function walletNumberSchema(method: (typeof MOBILE_WALLET_METHODS)[number]) {
  return method === 'ROCKET' ? rocketNumberSchema : bdPhoneSchema;
}

// ── POST /commissions/settlements (worker) ──────────────────────────────

export const createSettlementBodySchema = z
  .object({
    commissionIds: z
      .array(idSchema)
      .min(1, 'অন্তত একটা বকেয়া বাছুন')
      .max(SETTLEMENT_MAX_COMMISSIONS)
      .refine((ids) => new Set(ids).size === ids.length, 'একই বকেয়া দুবার দেওয়া যাবে না'),
    amount: poishaSchema
      .refine((value) => value > 0, 'টাকার পরিমাণ দিন')
      .meta({
        description: 'Must equal the sum of the selected commissions (api checks).',
      }),
    method: settlementMethodSchema,
    trxId: trxIdSchema,
    senderAccount: z
      .string()
      .trim()
      .min(1, 'কোন নম্বর বা অ্যাকাউন্ট থেকে পাঠালেন লিখুন')
      .max(SENDER_ACCOUNT_MAX_LENGTH),
    proofKey: uploadKeySchema.optional().meta({ description: 'PAYMENT_PROOF upload key.' }),
    note: z.string().trim().max(255).optional(),
  })
  .transform((body, ctx) => {
    // Wallet numbers are stored in one format so admins can match them against statements.
    if (!isMobileWallet(body.method)) return body;
    const result =
      body.method === 'ROCKET'
        ? rocketNumberSchema.safeParse(body.senderAccount)
        : bdPhoneSchema.safeParse(body.senderAccount);
    if (!result.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['senderAccount'],
        message: result.error.issues[0]?.message ?? 'সঠিক নম্বর দিন',
      });
      return z.NEVER;
    }
    return { ...body, senderAccount: result.data };
  })
  .meta({ id: 'CreateSettlementBody' });
export type CreateSettlementBody = z.input<typeof createSettlementBodySchema>;
export type CreateSettlementData = z.output<typeof createSettlementBodySchema>;

// ── POST /admin/settlements/:id/review (admin) ──────────────────────────

export const reviewSettlementBodySchema = z
  .object({
    decision: z.enum(['VERIFIED', 'REJECTED']),
    note: z.string().trim().max(255).optional(),
  })
  .refine((body) => body.decision === 'VERIFIED' || (body.note ?? '') !== '', {
    path: ['note'],
    message: 'প্রত্যাখ্যানের কারণ লিখুন',
  })
  .meta({ id: 'ReviewSettlementBody' });
export type ReviewSettlementBody = z.infer<typeof reviewSettlementBodySchema>;

export const settlementSchema = z
  .object({
    id: idSchema,
    workerId: idSchema,
    amount: poishaSchema,
    method: settlementMethodSchema,
    trxId: z.string(),
    senderAccount: z.string(),
    proofUrl: z.url().nullable().meta({ description: 'Short-lived link (private file).' }),
    status: settlementStatusSchema,
    note: z.string().nullable(),
    commissionIds: z.array(idSchema),
    verifiedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Settlement' });
export type Settlement = z.infer<typeof settlementSchema>;

/** GET /admin/settlements, GET /admin/settlements/:id and the review: who sent the money too. */
export const adminSettlementSchema = settlementSchema
  .extend({
    worker: z.object({
      id: idSchema,
      workerCode: z.string().nullable(),
      name: z.string().nullable(),
      phone: z.string(),
    }),
  })
  .meta({ id: 'AdminSettlement' });
export type AdminSettlement = z.infer<typeof adminSettlementSchema>;

// ── GET /commissions/settlements (worker) and GET /admin/settlements ────

/** Newest first; `status` narrows the list (admins usually ask for PENDING). */
export const listSettlementsQuerySchema = paginationQuerySchema
  .extend({ status: settlementStatusSchema.optional() })
  .meta({ id: 'ListSettlementsQuery' });
export type ListSettlementsQuery = z.output<typeof listSettlementsQuerySchema>;

// ── Platform accounts: app_settings key `payment_accounts`, GET /payment-accounts ──

export const PAYMENT_ACCOUNTS_SETTING_KEY = 'payment_accounts';

export const MOBILE_WALLET_ACCOUNT_TYPES = ['PERSONAL', 'AGENT', 'MERCHANT'] as const;
export const MOBILE_WALLET_ACCOUNT_TYPE_LABELS: Record<
  (typeof MOBILE_WALLET_ACCOUNT_TYPES)[number],
  string
> = {
  PERSONAL: 'পার্সোনাল (সেন্ড মানি)',
  AGENT: 'এজেন্ট (ক্যাশ আউট)',
  MERCHANT: 'মার্চেন্ট (পেমেন্ট)',
};

const walletAccountSchema = z.object({
  number: bdPhoneSchema,
  type: z.enum(MOBILE_WALLET_ACCOUNT_TYPES),
});

/**
 * Where workers send commission. Stored in app_settings (never in code) and edited by admins.
 * A method missing here is not offered in the app.
 */
export const paymentAccountsSchema = z
  .object({
    BKASH: walletAccountSchema.optional(),
    NAGAD: walletAccountSchema.optional(),
    ROCKET: z
      .object({ number: rocketNumberSchema, type: z.enum(MOBILE_WALLET_ACCOUNT_TYPES) })
      .optional(),
    BANK_TRANSFER: z
      .object({
        bankName: z.string().trim().min(1).max(100),
        branch: z.string().trim().min(1).max(100),
        accountName: z.string().trim().min(1).max(100),
        accountNumber: z
          .string()
          .trim()
          .regex(/^\d{6,20}$/, 'সঠিক অ্যাকাউন্ট নম্বর দিন'),
        routingNumber: z
          .string()
          .trim()
          .regex(/^\d{9}$/, 'রাউটিং নম্বর ৯ সংখ্যার')
          .optional(),
      })
      .optional(),
  })
  .meta({ id: 'PaymentAccounts' });
export type PaymentAccounts = z.output<typeof paymentAccountsSchema>;
