/**
 * Fake GET /admin/stats for the MSW handlers. The cards count the mock data itself, so they move
 * with what the admin does. The charts add a made-up past, or they would be almost empty.
 */
import {
  canReviewOrderPayment,
  LOW_STOCK_THRESHOLD,
  OPEN_COMPLAINT_STATUSES,
  ORDER_STOCK_TAKEN_STATUSES,
  STATS_CHART_DAYS,
  STATS_CHART_MONTHS,
  adminStatsSchema,
  dataResponse,
  dhakaDateOf,
  dhakaMonthKey,
  lastDhakaDays,
  lastDhakaMonths,
  type AdminProduct,
  type BookingStatus,
} from '@mistri/shared';

import type { StoredComplaint } from './admin-complaints';
import type { WorkerAccount } from './admin-workers';
import { ok, type MockResult, type StoredBooking } from './bookings';
import { MOCK_SKILLS } from './catalog-data';
import type { MoneyStore } from './commissions';
import type { StoredOrder } from './shop-orders';

const ACTIVE: readonly BookingStatus[] = ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'];
const PAST_BOOKINGS_PER_DAY = [2, 4, 3, 0, 5, 6, 3, 1, 4, 7];
const PAST_SKILL_ORDER = [1, 2, 1, 6, 3, 1, 2, 5, 1, 4];
const PAST_COMMISSION_TAKA = [4200, 6100, 5300, 8800, 11_400];

const total = (amounts: readonly number[]) => amounts.reduce((sum, amount) => sum + amount, 0);

export function adminStats(
  bookings: readonly StoredBooking[],
  complaints: readonly StoredComplaint[],
  accounts: readonly WorkerAccount[],
  money: MoneyStore,
  orders: readonly StoredOrder[],
  products: readonly AdminProduct[],
  now = new Date(),
): MockResult {
  const today = dhakaDateOf(now);
  const thisMonth = dhakaMonthKey(now);
  const days = lastDhakaDays(now, STATS_CHART_DAYS);
  const months = lastDhakaMonths(now, STATS_CHART_MONTHS);

  const made = days.slice(0, -1).flatMap((date, i) =>
    Array.from(
      { length: PAST_BOOKINGS_PER_DAY[i % PAST_BOOKINGS_PER_DAY.length] ?? 0 },
      (_, n) => ({
        date,
        skillId: PAST_SKILL_ORDER[(i + n) % PAST_SKILL_ORDER.length] ?? 1,
      }),
    ),
  );
  const real = bookings
    .map((b) => ({ date: dhakaDateOf(new Date(b.createdAt)), skillId: b.skill.id }))
    .filter(({ date }) => days.includes(date));
  const recent = [...made, ...real];
  const commissions = money.commissions.filter((c) => c.status === 'DUE' || c.status === 'PAID');

  return ok(dataResponse(adminStatsSchema), {
    data: {
      cards: {
        todayBookings: real.filter(({ date }) => date === today).length,
        pendingBookings: bookings.filter((b) => b.status === 'PENDING').length,
        activeBookings: bookings.filter((b) => ACTIVE.includes(b.status)).length,
        pendingWorkerApplications: accounts.filter(
          (a) => a.worker?.status === 'PENDING_VERIFICATION',
        ).length,
        commissionDueTotal: total(
          commissions.filter((c) => c.status === 'DUE').map((c) => c.amount),
        ),
        commissionCollectedThisMonth: total(
          money.settlements
            .filter(
              (s) =>
                s.status === 'VERIFIED' &&
                s.verifiedAt &&
                dhakaMonthKey(s.verifiedAt) === thisMonth,
            )
            .map((s) => s.amount),
        ),
        pendingSettlements: money.settlements.filter((s) => s.status === 'PENDING').length,
        openComplaints: complaints.filter((c) => OPEN_COMPLAINT_STATUSES.includes(c.status)).length,
      },
      charts: {
        bookingsPerDay: days.map((date) => ({
          date,
          count: recent.filter((b) => b.date === date).length,
        })),
        commissionPerMonth: months.map((month, i) => ({
          month,
          amount:
            (PAST_COMMISSION_TAKA[i] ?? 0) * 100 +
            total(
              commissions.filter((c) => dhakaMonthKey(c.createdAt) === month).map((c) => c.amount),
            ),
        })),
        bookingsBySkill: MOCK_SKILLS.map((skill) => ({
          skill,
          count: recent.filter((b) => b.skillId === skill.id).length,
        }))
          .filter(({ count }) => count > 0)
          .sort((a, b) => b.count - a.count),
      },
      shop: {
        pendingOrders: orders.filter((o) => o.status === 'PLACED').length,
        activeOrders: orders.filter((o) => ORDER_STOCK_TAKEN_STATUSES.includes(o.status)).length,
        pendingPayments: orders.filter(canReviewOrderPayment).length,
        salesThisMonth: total(
          orders
            .filter((o) => o.deliveredAt && dhakaMonthKey(o.deliveredAt) === thisMonth)
            .map((o) => o.total),
        ),
        lowStockProducts: products.filter((p) => p.isActive && p.stock <= LOW_STOCK_THRESHOLD)
          .length,
      },
      generatedAt: now.toISOString(),
    },
  });
}
