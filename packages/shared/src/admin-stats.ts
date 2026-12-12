/**
 * Admin dashboard contract (Phase G, M13c): GET /admin/stats. Decision E7.
 *
 * All days and months are Asia/Dhaka. Charts always return every bucket in order (zeros
 * included), so the web can draw them without filling gaps.
 *
 * NOT checked here (apps/api must do it in the service):
 * - ADMIN only; the web polls every ADMIN_STATS_POLL_SECONDS while the tab is visible
 * - bucket bounds with `dhakaDayRangeToUtc()`; buckets from `lastDhakaDays()` / `lastDhakaMonths()`
 * - `shop` (M15): pendingOrders = PLACED, activeOrders = CONFIRMED + READY_FOR_PICKUP +
 *   OUT_FOR_DELIVERY, pendingPayments = wallet orders PLACED with paymentStatus PENDING,
 *   salesThisMonth = total of orders DELIVERED this Dhaka month, lowStockProducts = active
 *   products with stock ≤ LOW_STOCK_THRESHOLD
 */
import { z } from 'zod';

import { skillSchema } from './catalog.js';
import { poishaSchema } from './common.js';
import { dhakaDateOf, dhakaDateSchema, dhakaMonthKey } from './worker-dashboard.js';

export const ADMIN_STATS_POLL_SECONDS = 60;
export const STATS_CHART_DAYS = 30;
export const STATS_CHART_MONTHS = 6;

const DAY_MS = 24 * 60 * 60 * 1000;
const countSchema = z.number().int().nonnegative();
const monthKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .meta({ example: '2026-12' });

// ── Buckets ─────────────────────────────────────────────────────────────

/** The last `n` Dhaka days ending today, oldest first, e.g. ["2026-11-13", …, "2026-12-12"]. */
export function lastDhakaDays(now: Date, n: number): string[] {
  return Array.from({ length: n }, (_, i) =>
    dhakaDateOf(new Date(now.getTime() - (n - 1 - i) * DAY_MS)),
  );
}

/** The last `n` Dhaka months ending this month, oldest first, e.g. ["2026-07", …, "2026-12"]. */
export function lastDhakaMonths(now: Date, n: number): string[] {
  const [year, month] = dhakaMonthKey(now).split('-').map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 1 - (n - 1 - i), 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

// ── GET /admin/stats ────────────────────────────────────────────────────

export const adminStatsSchema = z
  .object({
    cards: z.object({
      todayBookings: countSchema.meta({ description: 'Bookings created today (Dhaka).' }),
      pendingBookings: countSchema.meta({ description: 'PENDING: waiting for a worker.' }),
      activeBookings: countSchema.meta({ description: 'ASSIGNED + ACCEPTED + IN_PROGRESS.' }),
      pendingWorkerApplications: countSchema.meta({ description: 'PENDING_VERIFICATION.' }),
      commissionDueTotal: poishaSchema.meta({ description: 'All DUE commissions.' }),
      commissionCollectedThisMonth: poishaSchema.meta({
        description: 'Settlements VERIFIED this Dhaka month.',
      }),
      pendingSettlements: countSchema.meta({ description: 'Settlements waiting for a check.' }),
      openComplaints: countSchema.meta({ description: 'OPEN + IN_REVIEW.' }),
    }),
    charts: z.object({
      bookingsPerDay: z
        .array(z.object({ date: dhakaDateSchema, count: countSchema }))
        .meta({ description: `Last ${STATS_CHART_DAYS} Dhaka days by createdAt, oldest first.` }),
      commissionPerMonth: z.array(z.object({ month: monthKeySchema, amount: poishaSchema })).meta({
        description: `Last ${STATS_CHART_MONTHS} Dhaka months, DUE + PAID by createdAt, oldest first.`,
      }),
      bookingsBySkill: z
        .array(z.object({ skill: skillSchema, count: countSchema }))
        .meta({ description: `Last ${STATS_CHART_DAYS} days, most bookings first.` }),
    }),
    shop: z
      .object({
        pendingOrders: countSchema,
        activeOrders: countSchema,
        pendingPayments: countSchema,
        salesThisMonth: poishaSchema,
        lowStockProducts: countSchema,
      })
      .optional()
      .meta({ description: 'Shop numbers (M15). Missing until the shop api ships.' }),
    generatedAt: z.iso.datetime(),
  })
  .meta({ id: 'AdminStats' });
export type AdminStats = z.infer<typeof adminStatsSchema>;
