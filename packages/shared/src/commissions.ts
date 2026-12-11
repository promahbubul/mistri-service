/**
 * Commission contract (Phase F, M12a): what a worker owes the platform per confirmed booking,
 * the admin list, waiving, and the admin-editable settings. Paying it (settlements) is in
 * payments.ts (decision 0004).
 *
 * NOT checked here (apps/api must do it in the service):
 * - the commission row is created at CONFIRM (M11b) with
 *   `calculateCommission(finalAmount, effectiveCommissionRate(skill.commissionRateBps, settings))`
 * - a WORKER sees only their own commissions
 * - `overdueOnly` / `meta.overdue` use `isCommissionOverdue()` with settings from app_settings
 * - waive: lock the row, `canWaiveCommission()` else 409 COMMISSION_NOT_DUE, set WAIVED and write
 *   `audit_logs` COMMISSION_WAIVED (reason, before, after) in one transaction
 * - settings PATCH: write only the sent keys to app_settings plus `audit_logs` SETTING_UPDATED
 *   (before, after). Existing commission rows keep their `rate_bps`.
 */
import { z } from 'zod';

import { bookingNoSchema } from './bookings.js';
import { skillSchema } from './catalog.js';
import {
  basisPointsSchema,
  idSchema,
  paginationQuerySchema,
  poishaSchema,
  type ApiErrorCode,
} from './common.js';
import {
  commissionStatusSchema,
  settlementStatusSchema,
  type CommissionStatus,
  type SettlementStatus,
} from './enums.js';

const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });
/** `?overdueOnly=true|false`. Not z.coerce.boolean(), which turns the string "false" into true. */
const booleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

// ── Settings (app_settings) ─────────────────────────────────────────────

/** app_settings keys behind each field (seeded in packages/db/prisma/seed.ts). */
export const COMMISSION_SETTING_KEYS = {
  defaultRateBps: 'default_commission_rate_bps',
  dueLimitPoisha: 'commission_due_limit_poisha',
  dueMaxDays: 'commission_due_max_days',
} as const;

/** Bounds an admin may set (decision D8). */
export const COMMISSION_RATE_MAX_BPS = 5_000; // 50%
export const COMMISSION_DUE_LIMIT_MAX_POISHA = 100_000_000; // ৳10,00,000
export const COMMISSION_DUE_MAX_DAYS_MIN = 1;
export const COMMISSION_DUE_MAX_DAYS_MAX = 365;

export const commissionSettingsSchema = z
  .object({
    defaultRateBps: basisPointsSchema
      .max(COMMISSION_RATE_MAX_BPS, 'কমিশনের হার ৫০%-এর বেশি হতে পারে না')
      .meta({ description: 'Used when the skill has no own rate. 1000 = 10%.', example: 1000 }),
    dueLimitPoisha: poishaSchema
      .max(COMMISSION_DUE_LIMIT_MAX_POISHA, 'বকেয়ার সীমা অনেক বেশি')
      .meta({ description: 'Overdue when the total due is above this.', example: 500_000 }),
    dueMaxDays: z
      .number()
      .int()
      .min(COMMISSION_DUE_MAX_DAYS_MIN, 'অন্তত ১ দিন দিন')
      .max(COMMISSION_DUE_MAX_DAYS_MAX, 'সর্বোচ্চ ৩৬৫ দিন')
      .meta({ description: 'Overdue when the oldest due is older than this.', example: 30 }),
  })
  .meta({ id: 'CommissionSettings' });
export type CommissionSettings = z.infer<typeof commissionSettingsSchema>;

/** Same values as the seed; the api falls back to these if a key is missing. */
export const DEFAULT_COMMISSION_SETTINGS: CommissionSettings = {
  defaultRateBps: 1_000,
  dueLimitPoisha: 500_000,
  dueMaxDays: 30,
};

/** PATCH /admin/settings/commission: any of the fields, at least one. */
export const updateCommissionSettingsBodySchema = commissionSettingsSchema
  .partial()
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'অন্তত একটা সেটিং বদলান',
  })
  .meta({ id: 'UpdateCommissionSettingsBody' });
export type UpdateCommissionSettingsBody = z.infer<typeof updateCommissionSettingsBodySchema>;

// ── Calculations ────────────────────────────────────────────────────────

/** The skill's own rate, or the default when the skill has none (null). */
export function effectiveCommissionRate(
  skillRateBps: number | null | undefined,
  defaultRateBps: number,
): number {
  return skillRateBps ?? defaultRateBps;
}

/** Commission in poisha, rounded to the nearest poisha, .5 up (decision D3). */
export function calculateCommission(baseAmount: number, rateBps: number): number {
  return Math.round((baseAmount * rateBps) / 10_000);
}

/**
 * True when the worker's dues are past a limit (decision D7): the total is ABOVE
 * `dueLimitPoisha`, or the oldest due commission is MORE than `dueMaxDays` old.
 * Equal to a limit is not overdue.
 */
export function isCommissionOverdue(
  due: { dueTotal: number; oldestDueAt: Date | string | null },
  settings: Pick<CommissionSettings, 'dueLimitPoisha' | 'dueMaxDays'>,
  now: Date,
): boolean {
  if (due.dueTotal <= 0) return false;
  if (due.dueTotal > settings.dueLimitPoisha) return true;
  if (due.oldestDueAt === null) return false;
  const ageMs = now.getTime() - new Date(due.oldestDueAt).getTime();
  return ageMs > settings.dueMaxDays * 24 * 60 * 60_000;
}

/**
 * Only a DUE commission that is not waiting in a PENDING settlement can be waived (decision D4).
 * `settlementStatus` is the status of the linked settlement, or null.
 */
export function canWaiveCommission(commission: {
  status: CommissionStatus;
  settlementStatus: SettlementStatus | null;
}): boolean {
  return commission.status === 'DUE' && commission.settlementStatus !== 'PENDING';
}

// ── Responses ───────────────────────────────────────────────────────────

export const commissionSchema = z
  .object({
    id: idSchema,
    bookingId: idSchema,
    bookingNo: bookingNoSchema,
    skill: skillSchema,
    confirmedAt: timestampSchema.meta({ description: 'When the booking was confirmed.' }),
    baseAmount: poishaSchema.meta({ description: 'Final bill of the booking.' }),
    rateBps: basisPointsSchema.meta({ description: 'Rate used at the time. 1000 = 10%.' }),
    amount: poishaSchema,
    status: commissionStatusSchema,
    settlementStatus: settlementStatusSchema
      .nullable()
      .meta({ description: 'Status of the linked settlement, null when none.' }),
    createdAt: timestampSchema,
  })
  .meta({ id: 'Commission' });
export type Commission = z.infer<typeof commissionSchema>;

export const adminCommissionSchema = commissionSchema
  .extend({
    worker: z.object({
      id: idSchema,
      workerCode: z.string().nullable().meta({ example: 'M247-001' }),
      name: z.string().nullable(),
      phone: z.string(),
    }),
  })
  .meta({ id: 'AdminCommission' });
export type AdminCommission = z.infer<typeof adminCommissionSchema>;

// ── GET /commissions (worker) ───────────────────────────────────────────

export const listCommissionsQuerySchema = paginationQuerySchema
  .extend({ status: commissionStatusSchema.optional() })
  .meta({ id: 'ListCommissionsQuery' });
export type ListCommissionsQuery = z.output<typeof listCommissionsQuerySchema>;

/** Totals cover ALL the worker's DUE commissions, not only the current page or filter. */
export const commissionsResponseSchema = z
  .object({
    data: z.array(commissionSchema),
    meta: z.object({
      nextCursor: z.string().nullable(),
      dueTotal: poishaSchema,
      dueCount: z.number().int().nonnegative(),
      oldestDueAt: timestampSchema.nullable(),
      overdue: z.boolean().meta({ description: 'isCommissionOverdue(); show a red warning.' }),
    }),
  })
  .meta({ id: 'CommissionsResponse' });
export type CommissionsResponse = z.infer<typeof commissionsResponseSchema>;

// ── GET /admin/commissions ──────────────────────────────────────────────

export const adminListCommissionsQuerySchema = paginationQuerySchema
  .extend({
    status: commissionStatusSchema.optional(),
    workerId: idSchema.optional(),
    overdueOnly: booleanQuery
      .optional()
      .meta({ description: 'Only DUE commissions of workers who are overdue.' }),
    from: timestampSchema.optional().meta({ description: 'createdAt ≥ from' }),
    to: timestampSchema.optional().meta({ description: 'createdAt < to' }),
  })
  .refine((query) => !query.from || !query.to || Date.parse(query.from) < Date.parse(query.to), {
    path: ['to'],
    message: 'শেষের তারিখ শুরুর পরে হতে হবে',
  })
  .meta({ id: 'AdminListCommissionsQuery' });
export type AdminListCommissionsQuery = z.output<typeof adminListCommissionsQuerySchema>;

/** Totals cover every row matching the filter, not only the current page. */
export const adminCommissionsResponseSchema = z
  .object({
    data: z.array(adminCommissionSchema),
    meta: z.object({
      nextCursor: z.string().nullable(),
      dueTotal: poishaSchema,
      paidTotal: poishaSchema,
      waivedTotal: poishaSchema,
    }),
  })
  .meta({ id: 'AdminCommissionsResponse' });
export type AdminCommissionsResponse = z.infer<typeof adminCommissionsResponseSchema>;

// ── POST /admin/commissions/:id/waive ───────────────────────────────────

export const WAIVE_REASON_MAX_LENGTH = 255;

export const waiveCommissionBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, 'মওকুফের কারণ লিখুন')
      .max(WAIVE_REASON_MAX_LENGTH, 'কারণ অনেক লম্বা'),
  })
  .meta({ id: 'WaiveCommissionBody' });
export type WaiveCommissionBody = z.infer<typeof waiveCommissionBodySchema>;

// ── Messages ────────────────────────────────────────────────────────────

/** Bangla `error.message` for the commission error codes. */
export const COMMISSION_ERROR_MESSAGES = {
  COMMISSION_NOT_DUE: 'এই কমিশন বকেয়া নেই বা পরিশোধ যাচাইয়ের অপেক্ষায় আছে, তাই মওকুফ করা যাবে না',
} as const satisfies Partial<Record<ApiErrorCode, string>>;
