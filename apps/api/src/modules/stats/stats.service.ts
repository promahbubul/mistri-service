import type { PrismaClient } from '../../db/index.ts';
import {
  ACTIVE_ORDER_STATUSES,
  LOW_STOCK_THRESHOLD,
  STATS_CHART_DAYS,
  STATS_CHART_MONTHS,
  currentDhakaMonth,
  dhakaDayRangeToUtc,
  lastDhakaDays,
  lastDhakaMonths,
  type AdminStats,
} from '../../contracts/index.ts';

import { toSkill, type SkillUrls } from '../catalog/skill.mapper.ts';

export interface StatsServiceDeps {
  prisma: PrismaClient;
  storage: SkillUrls;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

export function createStatsService({ prisma, storage, now = () => new Date() }: StatsServiceDeps) {
  return {
    /** GET /admin/stats: the dashboard cards and charts, all days and months in Asia/Dhaka. */
    async get(): Promise<AdminStats> {
      const at = now();
      const days = lastDhakaDays(at, STATS_CHART_DAYS);
      const months = lastDhakaMonths(at, STATS_CHART_MONTHS);
      const today = days.at(-1) ?? '';
      const todayRange = dhakaDayRangeToUtc(today, today);
      const thisMonth = currentDhakaMonth(at);
      const monthRange = dhakaDayRangeToUtc(thisMonth.from, thisMonth.to);
      const chartRange = dhakaDayRangeToUtc(days[0] ?? today, today);
      const firstMonth = months[0] ?? thisMonth.from.slice(0, 7);
      const monthsRange = { start: dhakaDayRangeToUtc(`${firstMonth}-01`, today).start };

      const [
        todayBookings,
        pendingBookings,
        activeBookings,
        pendingWorkerApplications,
        due,
        collected,
        pendingSettlements,
        openComplaints,
        perDay,
        perMonth,
        bySkill,
        shop,
      ] = await Promise.all([
        prisma.booking.count({
          where: { createdAt: { gte: todayRange.start, lt: todayRange.end } },
        }),
        prisma.booking.count({ where: { status: 'PENDING' } }),
        prisma.booking.count({
          where: { status: { in: ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'] } },
        }),
        prisma.worker.count({ where: { status: 'PENDING_VERIFICATION' } }),
        prisma.commission.aggregate({ where: { status: 'DUE' }, _sum: { amount: true } }),
        prisma.commissionSettlement.aggregate({
          where: { status: 'VERIFIED', verifiedAt: { gte: monthRange.start, lt: monthRange.end } },
          _sum: { amount: true },
        }),
        prisma.commissionSettlement.count({ where: { status: 'PENDING' } }),
        prisma.complaint.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
        // Asia/Dhaka is UTC+6 all year (no daylight saving): shift by a fixed 6 hours.
        prisma.$queryRaw<{ day: string; count: number | bigint }[]>`
          SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL 6 HOUR), '%Y-%m-%d') AS day,
                 COUNT(*) AS count
          FROM bookings
          WHERE created_at >= ${chartRange.start} AND created_at < ${chartRange.end}
          GROUP BY day`,
        prisma.$queryRaw<{ month: string; amount: number | bigint | string | null }[]>`
          SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL 6 HOUR), '%Y-%m') AS month,
                 SUM(amount) AS amount
          FROM commissions
          WHERE status IN ('DUE', 'PAID') AND created_at >= ${monthsRange.start}
            AND created_at < ${chartRange.end}
          GROUP BY month`,
        prisma.booking.groupBy({
          by: ['skillId'],
          where: { createdAt: { gte: chartRange.start, lt: chartRange.end } },
          _count: { _all: true },
        }),
        Promise.all([
          prisma.order.count({ where: { status: 'PLACED' } }),
          prisma.order.count({
            where: { status: { in: ACTIVE_ORDER_STATUSES.filter((s) => s !== 'PLACED') } },
          }),
          prisma.order.count({
            where: { status: 'PLACED', paymentMethod: { not: 'CASH' }, paymentStatus: 'PENDING' },
          }),
          prisma.order.aggregate({
            where: {
              status: 'DELIVERED',
              deliveredAt: { gte: monthRange.start, lt: monthRange.end },
            },
            _sum: { total: true },
          }),
          prisma.product.count({ where: { isActive: true, stock: { lte: LOW_STOCK_THRESHOLD } } }),
        ]),
      ]);
      const [pendingOrders, activeOrders, pendingPayments, sales, lowStockProducts] = shop;

      const dayCounts = new Map(perDay.map((row) => [row.day, Number(row.count)]));
      const monthAmounts = new Map(perMonth.map((row) => [row.month, Number(row.amount ?? 0)]));
      const skills = await prisma.skill.findMany({
        where: { id: { in: bySkill.map((row) => row.skillId) } },
      });
      const skillById = new Map(skills.map((skill) => [skill.id, skill]));

      return {
        cards: {
          todayBookings,
          pendingBookings,
          activeBookings,
          pendingWorkerApplications,
          commissionDueTotal: due._sum.amount ?? 0,
          commissionCollectedThisMonth: collected._sum.amount ?? 0,
          pendingSettlements,
          openComplaints,
        },
        charts: {
          bookingsPerDay: days.map((date) => ({ date, count: dayCounts.get(date) ?? 0 })),
          commissionPerMonth: months.map((month) => ({
            month,
            amount: monthAmounts.get(month) ?? 0,
          })),
          bookingsBySkill: bySkill
            .flatMap((row) => {
              const skill = skillById.get(row.skillId);
              return skill ? [{ skill: toSkill(skill, storage), count: row._count._all }] : [];
            })
            .sort((a, b) => b.count - a.count || a.skill.id - b.skill.id),
        },
        shop: {
          pendingOrders,
          activeOrders,
          pendingPayments,
          salesThisMonth: sales._sum.total ?? 0,
          lowStockProducts,
        },
        generatedAt: at.toISOString(),
      };
    },
  };
}

export type StatsService = ReturnType<typeof createStatsService>;
