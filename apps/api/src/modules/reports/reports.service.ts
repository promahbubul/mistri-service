import type { PrismaClient } from '../../db/index.ts';
import {
  BOOKING_STATUS_LABELS,
  COMMISSION_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  REPORT_COLUMNS,
  REPORT_ERROR_MESSAGES,
  REPORT_MAX_ROWS,
  REPORT_TYPE_LABELS,
  WORKER_STATUS_LABELS,
  dhakaDayRangeToUtc,
  formatPhoneLocal,
  reportFileName,
  type ReportQuery,
  type ReportType,
} from '../../contracts/index.ts';

import type { ReportRow, ReportSheet } from '../../lib/xlsx.ts';
import { AppError } from '../../shared/app-error.ts';
import { loadStoreSales } from '../stores/store-sales.ts';

export interface ReportsServiceDeps {
  prisma: PrismaClient;
}

export interface Report extends ReportSheet {
  fileName: string;
}

type Range = { start: Date; end: Date };

/** Every month key from `from` to `to` (Dhaka days), e.g. "2026-11", "2026-12". */
function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [year, month] = from.split('-').map(Number) as [number, number];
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

/** A report bigger than REPORT_MAX_ROWS is refused before any row is read. */
function checkSize(count: number): void {
  if (count > REPORT_MAX_ROWS) {
    throw new AppError(400, 'REPORT_TOO_LARGE', REPORT_ERROR_MESSAGES.REPORT_TOO_LARGE);
  }
}

export function createReportsService({ prisma }: ReportsServiceDeps) {
  /** Bookings created in the range, oldest first. */
  async function bookingRows(range: Range): Promise<ReportRow[]> {
    const where = { createdAt: { gte: range.start, lt: range.end } };
    checkSize(await prisma.booking.count({ where }));
    const bookings = await prisma.booking.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        customer: { select: { name: true } },
        worker: { select: { workerCode: true, user: { select: { name: true } } } },
        skill: { select: { nameBn: true } },
        area: { select: { nameBn: true } },
        payments: {
          where: { status: 'PAID' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { method: true },
        },
      },
    });
    return bookings.map((booking) => {
      const payment = booking.payments[0];
      return {
        bookingNo: booking.bookingNo,
        createdAt: booking.createdAt,
        scheduledAt: booking.scheduledAt,
        status: BOOKING_STATUS_LABELS[booking.status],
        skill: booking.skill.nameBn,
        area: booking.area.nameBn,
        customerName: booking.customer.name,
        workerCode: booking.worker?.workerCode ?? null,
        workerName: booking.worker?.user.name ?? null,
        finalAmount: booking.finalAmount,
        paymentMethod: payment ? PAYMENT_METHOD_LABELS[payment.method] : null,
      };
    });
  }

  /** Commissions created in the range, oldest first. */
  async function commissionRows(range: Range): Promise<ReportRow[]> {
    const where = { createdAt: { gte: range.start, lt: range.end } };
    checkSize(await prisma.commission.count({ where }));
    const commissions = await prisma.commission.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        booking: { select: { bookingNo: true, confirmedAt: true } },
        worker: { select: { workerCode: true, user: { select: { name: true } } } },
        settlement: { select: { trxId: true } },
      },
    });
    return commissions.map((commission) => ({
      bookingNo: commission.booking.bookingNo,
      confirmedAt: commission.booking.confirmedAt,
      workerCode: commission.worker.workerCode,
      workerName: commission.worker.user.name,
      baseAmount: commission.baseAmount,
      rate: commission.rateBps,
      amount: commission.amount,
      status: COMMISSION_STATUS_LABELS[commission.status],
      settlementTrxId: commission.settlement?.trxId ?? null,
    }));
  }

  /** Workers approved in the range (whatever their status is now), oldest approval first. */
  async function workerRows(range: Range): Promise<ReportRow[]> {
    const where = { approvedAt: { gte: range.start, lt: range.end } };
    checkSize(await prisma.worker.count({ where }));
    const [workers, dues] = await Promise.all([
      prisma.worker.findMany({
        where,
        orderBy: [{ approvedAt: 'asc' }, { id: 'asc' }],
        include: {
          user: { select: { name: true, phone: true } },
          skills: { include: { skill: { select: { nameBn: true } } } },
          areas: { include: { area: { select: { nameBn: true } } } },
        },
      }),
      prisma.commission.groupBy({
        by: ['workerId'],
        where: { status: 'DUE' },
        _sum: { amount: true },
      }),
    ]);
    const dueByWorker = new Map(dues.map((due) => [due.workerId, due._sum.amount ?? 0]));
    return workers.map((worker) => ({
      workerCode: worker.workerCode,
      name: worker.user.name,
      phone: formatPhoneLocal(worker.user.phone),
      status: WORKER_STATUS_LABELS[worker.status],
      skills: worker.skills.map((link) => link.skill.nameBn).join(', '),
      areas: worker.areas.map((link) => link.area.nameBn).join(', '),
      totalJobs: worker.totalJobs,
      avgRating: Number(worker.avgRating),
      commissionDue: dueByWorker.get(worker.id) ?? 0,
      approvedAt: worker.approvedAt,
    }));
  }

  /** One row per Dhaka month in the range, by the booking's confirmedAt; empty months are zero. */
  async function earningRows(range: Range, query: ReportQuery): Promise<ReportRow[]> {
    type Sum = number | bigint | string | null;
    const totals = await prisma.$queryRaw<
      {
        month: string;
        jobs: Sum;
        gross: Sum;
        commission: Sum;
        collected: Sum;
        waived: Sum;
        due: Sum;
      }[]
    >`
      SELECT DATE_FORMAT(DATE_ADD(b.confirmed_at, INTERVAL 6 HOUR), '%Y-%m') AS month,
             COUNT(*) AS jobs,
             SUM(COALESCE(b.final_amount, 0)) AS gross,
             SUM(CASE WHEN c.status IN ('DUE', 'PAID') THEN c.amount ELSE 0 END) AS commission,
             SUM(CASE WHEN c.status = 'PAID' THEN c.amount ELSE 0 END) AS collected,
             SUM(CASE WHEN c.status = 'WAIVED' THEN c.amount ELSE 0 END) AS waived,
             SUM(CASE WHEN c.status = 'DUE' THEN c.amount ELSE 0 END) AS due
      FROM bookings b
      LEFT JOIN commissions c ON c.booking_id = b.id
      WHERE b.confirmed_at >= ${range.start} AND b.confirmed_at < ${range.end}
      GROUP BY month`;
    const byMonth = new Map(totals.map((row) => [row.month, row]));
    return monthsBetween(query.from, query.to).map((month) => {
      const row = byMonth.get(month);
      return {
        month,
        jobs: Number(row?.jobs ?? 0),
        gross: Number(row?.gross ?? 0),
        commission: Number(row?.commission ?? 0),
        collected: Number(row?.collected ?? 0),
        waived: Number(row?.waived ?? 0),
        due: Number(row?.due ?? 0),
      };
    });
  }

  /** One row per product and store, most revenue first; the delivery fee is left out. */
  async function storeSalesRows(query: ReportQuery): Promise<ReportRow[]> {
    const sales = await loadStoreSales(prisma, { from: query.from, to: query.to });
    return sales.products.map((row) => ({
      store: row.store.nameBn,
      product: row.nameBn,
      quantity: row.quantity,
      revenue: row.revenue,
      cost: row.cost,
      profit: row.profit,
      unpricedQuantity: row.unpricedQuantity,
    }));
  }

  return {
    /** GET /admin/reports/:type: the rows and file name; `from`/`to` are whole Dhaka days. */
    async build(type: ReportType, query: ReportQuery): Promise<Report> {
      const range = dhakaDayRangeToUtc(query.from, query.to);
      const rows =
        type === 'bookings'
          ? await bookingRows(range)
          : type === 'commissions'
            ? await commissionRows(range)
            : type === 'workers'
              ? await workerRows(range)
              : type === 'earnings'
                ? await earningRows(range, query)
                : await storeSalesRows(query);
      return {
        fileName: reportFileName(type, query.from, query.to, query.format),
        sheetName: REPORT_TYPE_LABELS[type],
        columns: REPORT_COLUMNS[type],
        rows,
      };
    },
  };
}

export type ReportsService = ReturnType<typeof createReportsService>;
