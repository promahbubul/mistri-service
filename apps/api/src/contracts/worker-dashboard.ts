/**
 * Worker dashboard and earnings contract (Phase F, M12b).
 *
 * Definitions (decision D6): a job counts when its booking is CONFIRMED, dated by `confirmedAt`
 * in Asia/Dhaka. gross = sum of `finalAmount`, commission = sum of its commissions that are not
 * WAIVED (DUE + PAID), net = gross − commission. Cancelled or disputed bookings never count.
 *
 * NOT checked here (apps/api must do it in the service):
 * - only an APPROVED worker (403 WORKER_NOT_APPROVED otherwise), always their own data
 * - `resolveEarningsRange(query, now)` with the server clock, then `dhakaDayRangeToUtc()` for the
 *   SQL bounds (start inclusive, end exclusive); month buckets with `dhakaMonthKey(confirmedAt)`
 * - `commission.overdue` with `isCommissionOverdue()` and the app_settings limits
 */
import { z } from 'zod';

import { idSchema, poishaSchema } from './common.ts';
import { availabilitySchema, settlementStatusSchema } from './enums.ts';
import { settlementMethodSchema } from './payments.ts';
import { RATING_MAX } from './reviews.ts';

/** How often the app refreshes the dashboard (no sockets on Hostinger, decision 0003). */
export const WORKER_DASHBOARD_POLL_SECONDS = 30;
/** Longest earnings range one request may ask for. */
export const EARNINGS_MAX_RANGE_DAYS = 366;

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const timestampSchema = z.iso.datetime({ message: 'সঠিক সময় নয়' });
const countSchema = z.number().int().nonnegative();

// ── Dates in Asia/Dhaka ─────────────────────────────────────────────────

/** A calendar day in Asia/Dhaka, YYYY-MM-DD. */
export const dhakaDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'তারিখ YYYY-MM-DD আকারে দিন')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'সঠিক তারিখ নয়')
  .meta({ id: 'DhakaDate', example: '2026-12-01' });

/** Calendar day of `at` in Asia/Dhaka, e.g. "2026-12-01". */
export function dhakaDateOf(at: Date | string): string {
  return new Date(new Date(at).getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Month of `at` in Asia/Dhaka, e.g. "2026-12". */
export function dhakaMonthKey(at: Date | string): string {
  return dhakaDateOf(at).slice(0, 7);
}

/** First and last day of the Asia/Dhaka month that contains `now`. */
export function currentDhakaMonth(now: Date): { from: string; to: string } {
  const [year, month] = dhakaMonthKey(now).split('-').map(Number) as [number, number];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  return { from: `${prefix}-01`, to: `${prefix}-${String(lastDay).padStart(2, '0')}` };
}

/** UTC bounds for whole Dhaka days `from`..`to`: `start` inclusive, `end` exclusive. */
export function dhakaDayRangeToUtc(from: string, to: string): { start: Date; end: Date } {
  const start = new Date(Date.parse(`${from}T00:00:00.000Z`) - DHAKA_OFFSET_MS);
  const end = new Date(Date.parse(`${to}T00:00:00.000Z`) - DHAKA_OFFSET_MS + DAY_MS);
  return { start, end };
}

/** Number of days in `from`..`to`, both included. */
export function daysInRange(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
}

// ── GET /workers/me/dashboard ───────────────────────────────────────────

export const workerDashboardSchema = z
  .object({
    newBookings: countSchema.meta({ description: 'ASSIGNED, waiting for accept or reject.' }),
    activeBookings: countSchema.meta({ description: 'ACCEPTED + IN_PROGRESS.' }),
    completedJobs: countSchema.meta({ description: 'workers.totalJobs (confirmed).' }),
    thisMonthEarnings: poishaSchema.meta({ description: 'Net earnings this Dhaka month.' }),
    commission: z.object({
      dueTotal: poishaSchema,
      dueCount: countSchema,
      overdue: z.boolean().meta({ description: 'Show a red banner and a pay button.' }),
    }),
    rating: z.object({
      avgRating: z.number().min(0).max(RATING_MAX).meta({ example: 4.8 }),
      ratingCount: countSchema,
    }),
    availability: availabilitySchema,
  })
  .meta({ id: 'WorkerDashboard' });
export type WorkerDashboard = z.infer<typeof workerDashboardSchema>;

// ── GET /workers/me/earnings?from=&to= ──────────────────────────────────

/** Both dates or neither (then the current month). `from ≤ to`, at most 366 days. */
export const earningsQuerySchema = z
  .object({
    from: dhakaDateSchema.optional(),
    to: dhakaDateSchema.optional(),
  })
  .superRefine((query, ctx) => {
    if ((query.from === undefined) !== (query.to === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: [query.from === undefined ? 'from' : 'to'],
        message: 'শুরু আর শেষ দুটো তারিখই দিন',
      });
      return;
    }
    if (query.from === undefined || query.to === undefined) return;
    if (query.from > query.to) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'শেষের তারিখ শুরুর পরে হতে হবে' });
    } else if (daysInRange(query.from, query.to) > EARNINGS_MAX_RANGE_DAYS) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: `সর্বোচ্চ ${EARNINGS_MAX_RANGE_DAYS} দিনের হিসাব একবারে দেখা যায়`,
      });
    }
  })
  .meta({ id: 'EarningsQuery' });
export type EarningsQuery = z.infer<typeof earningsQuerySchema>;

/** The range the api reports: the query's dates, or the current Dhaka month. */
export function resolveEarningsRange(
  query: EarningsQuery,
  now: Date,
): { from: string; to: string } {
  return query.from && query.to ? { from: query.from, to: query.to } : currentDhakaMonth(now);
}

export const earningsTotalsSchema = z
  .object({
    jobs: countSchema,
    gross: poishaSchema.meta({ description: 'Sum of finalAmount of confirmed bookings.' }),
    commission: poishaSchema.meta({ description: 'DUE + PAID commissions, WAIVED excluded.' }),
    net: poishaSchema.meta({ description: 'gross − commission.' }),
  })
  .meta({ id: 'EarningsTotals' });
export type EarningsTotals = z.infer<typeof earningsTotalsSchema>;

export const earningsResponseSchema = z
  .object({
    range: z.object({ from: dhakaDateSchema, to: dhakaDateSchema }),
    summary: earningsTotalsSchema,
    months: z
      .array(earningsTotalsSchema.extend({ month: z.string().meta({ example: '2026-12' }) }))
      .meta({ description: 'One row per Dhaka month in the range, oldest first.' }),
    payments: z
      .array(
        z.object({
          id: idSchema,
          amount: poishaSchema,
          method: settlementMethodSchema,
          trxId: z.string(),
          status: settlementStatusSchema,
          createdAt: timestampSchema,
          verifiedAt: timestampSchema.nullable(),
        }),
      )
      .meta({ description: 'Commission settlements submitted in the range, newest first.' }),
  })
  .meta({ id: 'EarningsResponse' });
export type EarningsResponse = z.infer<typeof earningsResponseSchema>;

/** Totals from per-job rows (commission = 0 for a WAIVED one), so everyone sums the same way. */
export function sumEarnings(
  jobs: readonly { finalAmount: number; commission: number }[],
): EarningsTotals {
  const gross = jobs.reduce((total, job) => total + job.finalAmount, 0);
  const commission = jobs.reduce((total, job) => total + job.commission, 0);
  return { jobs: jobs.length, gross, commission, net: gross - commission };
}
