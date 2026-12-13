import type { PrismaClient } from '../../db/index.ts';
import {
  dhakaDayRangeToUtc,
  dhakaMonthKey,
  isCommissionOverdue,
  resolveEarningsRange,
  SETTLEMENT_METHODS,
  sumEarnings,
  type EarningsQuery,
  type EarningsResponse,
  type PaymentMethod,
  type SettlementMethod,
  type WorkerDashboard,
} from '../../contracts/index.ts';

import { loadCommissionSettings } from '../../lib/commission-settings.ts';
import { AppError } from '../../shared/app-error.ts';

export interface WorkerDashboardServiceDeps {
  prisma: PrismaClient;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

const isSettlementMethod = (method: PaymentMethod): method is SettlementMethod =>
  (SETTLEMENT_METHODS as readonly PaymentMethod[]).includes(method);

/** Every month key from `from` to `to` (YYYY-MM-DD), oldest first. */
function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [year, month] = from.slice(0, 7).split('-').map(Number) as [number, number];
  const last = to.slice(0, 7);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    months.push(key);
    if (key >= last) return months;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

export function createWorkerDashboardService({
  prisma,
  now = () => new Date(),
}: WorkerDashboardServiceDeps) {
  /** Dashboard and earnings are for APPROVED workers only, always their own data. */
  async function findApproved(userId: string) {
    const worker = await prisma.worker.findUnique({
      where: { userId },
      select: {
        id: true,
        status: true,
        totalJobs: true,
        avgRating: true,
        ratingCount: true,
        availability: true,
      },
    });
    if (!worker) throw new AppError(404, 'NOT_FOUND', 'আপনি এখনো মিস্ত্রী হিসেবে আবেদন করেননি');
    if (worker.status !== 'APPROVED') {
      throw new AppError(403, 'WORKER_NOT_APPROVED', 'অনুমোদনের পরে এটা দেখা যাবে');
    }
    return worker;
  }

  /**
   * Confirmed jobs in the Dhaka days `from`..`to`, one row each (decision D6): commission is
   * DUE + PAID, a WAIVED one (or none yet) counts as 0.
   */
  async function confirmedJobs(workerId: string, from: string, to: string) {
    const { start, end } = dhakaDayRangeToUtc(from, to);
    const rows = await prisma.booking.findMany({
      where: { workerId, status: 'CONFIRMED', confirmedAt: { gte: start, lt: end } },
      select: {
        finalAmount: true,
        confirmedAt: true,
        commission: { select: { amount: true, status: true } },
      },
    });
    return rows.map((row) => ({
      month: dhakaMonthKey(row.confirmedAt ?? start),
      finalAmount: row.finalAmount ?? 0,
      commission: row.commission && row.commission.status !== 'WAIVED' ? row.commission.amount : 0,
    }));
  }

  return {
    /** GET /workers/me/dashboard: the four cards, polled every 30 seconds. */
    async dashboard(userId: string): Promise<WorkerDashboard> {
      const worker = await findApproved(userId);
      const clock = now();
      const month = resolveEarningsRange({}, clock);

      const [newBookings, activeBookings, jobs, due, settings] = await Promise.all([
        prisma.booking.count({ where: { workerId: worker.id, status: 'ASSIGNED' } }),
        prisma.booking.count({
          where: { workerId: worker.id, status: { in: ['ACCEPTED', 'IN_PROGRESS'] } },
        }),
        confirmedJobs(worker.id, month.from, month.to),
        prisma.commission.aggregate({
          where: { workerId: worker.id, status: 'DUE' },
          _sum: { amount: true },
          _count: { _all: true },
          _min: { createdAt: true },
        }),
        loadCommissionSettings(prisma),
      ]);

      const dueTotal = due._sum.amount ?? 0;
      return {
        newBookings,
        activeBookings,
        completedJobs: worker.totalJobs,
        thisMonthEarnings: sumEarnings(jobs).net,
        commission: {
          dueTotal,
          dueCount: due._count._all,
          overdue: isCommissionOverdue(
            { dueTotal, oldestDueAt: due._min.createdAt },
            settings,
            clock,
          ),
        },
        rating: { avgRating: worker.avgRating.toNumber(), ratingCount: worker.ratingCount },
        availability: worker.availability,
      };
    },

    /** GET /workers/me/earnings: totals, one row per month, and commission payments sent. */
    async earnings(userId: string, query: EarningsQuery): Promise<EarningsResponse> {
      const worker = await findApproved(userId);
      const range = resolveEarningsRange(query, now());
      const { start, end } = dhakaDayRangeToUtc(range.from, range.to);

      const [jobs, settlements] = await Promise.all([
        confirmedJobs(worker.id, range.from, range.to),
        prisma.commissionSettlement.findMany({
          where: {
            workerId: worker.id,
            createdAt: { gte: start, lt: end },
            method: { in: [...SETTLEMENT_METHODS] },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
      ]);

      return {
        range,
        summary: sumEarnings(jobs),
        months: monthsBetween(range.from, range.to).map((month) => ({
          month,
          ...sumEarnings(jobs.filter((job) => job.month === month)),
        })),
        // The query keeps only settlement methods; the guard tells TypeScript the same.
        payments: settlements.flatMap(({ method, ...row }) =>
          isSettlementMethod(method)
            ? [
                {
                  id: row.id,
                  amount: row.amount,
                  method,
                  // Required when a settlement is submitted (payments.ts); the column allows null.
                  trxId: row.trxId ?? '',
                  status: row.status,
                  createdAt: row.createdAt.toISOString(),
                  verifiedAt: row.verifiedAt?.toISOString() ?? null,
                },
              ]
            : [],
        ),
      };
    },
  };
}

export type WorkerDashboardService = ReturnType<typeof createWorkerDashboardService>;
