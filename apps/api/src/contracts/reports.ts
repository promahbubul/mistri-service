/**
 * Report download contract (Phase G, M13c): GET /admin/reports/:type?from=&to=&format=.
 * Decision E6: Excel (xlsx) first; PDF only after a test shows pdfkit renders Bangla correctly.
 *
 * `REPORT_COLUMNS` fixes the columns and Bangla headers, so every report looks the same.
 *
 * NOT checked here (apps/api must do it in the service):
 * - ADMIN only; `from`/`to` are Dhaka days, converted with `dhakaDayRangeToUtc()`
 * - count rows first: more than REPORT_MAX_ROWS → 400 REPORT_TOO_LARGE (ask for a shorter range)
 * - stream the file with exceljs, `Content-Type: REPORT_CONTENT_TYPES[format]`,
 *   `Content-Disposition: attachment; filename="<reportFileName()>"`
 * - enum values through the Bangla label maps, money cells as taka numbers (`poishaToTaka`) with
 *   a ৳ number format, dates in Asia/Dhaka
 * - a download is a read: no `audit_logs` row, like other admin lists
 */
import { z } from 'zod';

import type { ApiErrorCode } from './common.ts';
import { EARNINGS_MAX_RANGE_DAYS, daysInRange, dhakaDateSchema } from './worker-dashboard.ts';

export const REPORT_MAX_ROWS = 10_000;
export const REPORT_MAX_RANGE_DAYS = EARNINGS_MAX_RANGE_DAYS;

export const REPORT_TYPES = [
  'bookings',
  'commissions',
  'workers',
  'earnings',
  'store-sales',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
export const reportTypeSchema = z.enum(REPORT_TYPES).meta({ id: 'ReportType' });

/** Only xlsx for now (decision E6). Add 'pdf' here once Bangla rendering is proven. */
export const REPORT_FORMATS = ['xlsx'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const REPORT_CONTENT_TYPES: Record<ReportFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  bookings: 'বুকিং',
  commissions: 'কমিশন',
  workers: 'মিস্ত্রী',
  earnings: 'মাসিক আয়',
  'store-sales': 'দোকানের বিক্রি ও লাভ',
};

// ── Columns ─────────────────────────────────────────────────────────────

export type ReportColumnKind = 'text' | 'number' | 'taka' | 'percent' | 'datetime' | 'date';

export interface ReportColumn {
  key: string;
  header: string;
  kind: ReportColumnKind;
}

const col = (key: string, header: string, kind: ReportColumnKind = 'text'): ReportColumn => ({
  key,
  header,
  kind,
});

export const REPORT_COLUMNS: Record<ReportType, readonly ReportColumn[]> = {
  bookings: [
    col('bookingNo', 'বুকিং নম্বর'),
    col('createdAt', 'বুকিংয়ের সময়', 'datetime'),
    col('scheduledAt', 'কাজের সময়', 'datetime'),
    col('status', 'অবস্থা'),
    col('skill', 'বিভাগ'),
    col('area', 'এলাকা'),
    col('customerName', 'গ্রাহক'),
    col('workerCode', 'মিস্ত্রীর আইডি'),
    col('workerName', 'মিস্ত্রী'),
    col('finalAmount', 'বিল', 'taka'),
    col('paymentMethod', 'পেমেন্টের পদ্ধতি'),
  ],
  commissions: [
    col('bookingNo', 'বুকিং নম্বর'),
    col('confirmedAt', 'নিশ্চিত হওয়ার সময়', 'datetime'),
    col('workerCode', 'মিস্ত্রীর আইডি'),
    col('workerName', 'মিস্ত্রী'),
    col('baseAmount', 'বিল', 'taka'),
    col('rate', 'হার', 'percent'),
    col('amount', 'কমিশন', 'taka'),
    col('status', 'অবস্থা'),
    col('settlementTrxId', 'TrxID'),
  ],
  workers: [
    col('workerCode', 'আইডি'),
    col('name', 'নাম'),
    col('phone', 'ফোন'),
    col('status', 'অবস্থা'),
    col('skills', 'বিভাগ'),
    col('areas', 'এলাকা'),
    col('totalJobs', 'সম্পন্ন কাজ', 'number'),
    col('avgRating', 'রেটিং', 'number'),
    col('commissionDue', 'বকেয়া কমিশন', 'taka'),
    col('approvedAt', 'অনুমোদনের তারিখ', 'date'),
  ],
  earnings: [
    col('month', 'মাস'),
    col('jobs', 'নিশ্চিত কাজ', 'number'),
    col('gross', 'মোট বিল', 'taka'),
    col('commission', 'কমিশন (মওকুফ বাদে)', 'taka'),
    col('collected', 'আদায় হয়েছে', 'taka'),
    col('waived', 'মওকুফ', 'taka'),
    col('due', 'বকেয়া', 'taka'),
  ],
  'store-sales': [
    col('store', 'দোকান'),
    col('product', 'পণ্য'),
    col('quantity', 'বিক্রি (সংখ্যা)', 'number'),
    col('revenue', 'বিক্রির টাকা', 'taka'),
    col('cost', 'কেনা দাম', 'taka'),
    col('profit', 'লাভ', 'taka'),
    col('unpricedQuantity', 'কেনা দাম ছাড়া বিক্রি (সংখ্যা)', 'number'),
  ],
};

/**
 * What each report covers in the date range: bookings by createdAt, commissions by createdAt,
 * workers by approvedAt (all approved workers when they joined in the range), earnings by the
 * booking's confirmedAt month, store-sales by the order's deliveredAt (DELIVERED orders only).
 */
export const REPORT_DATE_FIELDS: Record<ReportType, string> = {
  bookings: 'createdAt',
  commissions: 'createdAt',
  workers: 'approvedAt',
  earnings: 'confirmedAt',
  'store-sales': 'deliveredAt',
};

/** Poisha → taka for an Excel number cell (display only; never use the result for sums). */
export function poishaToTaka(poisha: number): number {
  return poisha / 100;
}

/** Basis points → percent for an Excel cell: 1000 → 10. */
export function bpsToPercent(bps: number): number {
  return bps / 100;
}

/** e.g. "mistri247-bookings-2026-12-01_2026-12-31.xlsx" (ASCII only, safe in headers). */
export function reportFileName(
  type: ReportType,
  from: string,
  to: string,
  format: ReportFormat,
): string {
  return `mistri247-${type}-${from}_${to}.${format}`;
}

// ── GET /admin/reports/:type ────────────────────────────────────────────

/** `to` is not before `from`, and the range is at most REPORT_MAX_RANGE_DAYS days. */
export function checkReportRange(
  query: { from: string; to: string },
  ctx: { addIssue: (issue: { code: 'custom'; path: string[]; message: string }) => void },
): void {
  if (query.from > query.to) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'শেষের তারিখ শুরুর পরে হতে হবে' });
  } else if (daysInRange(query.from, query.to) > REPORT_MAX_RANGE_DAYS) {
    ctx.addIssue({
      code: 'custom',
      path: ['to'],
      message: `সর্বোচ্চ ${REPORT_MAX_RANGE_DAYS} দিনের রিপোর্ট একবারে নেওয়া যায়`,
    });
  }
}

export const reportParamsSchema = z.object({ type: reportTypeSchema });

export const reportQuerySchema = z
  .object({
    from: dhakaDateSchema,
    to: dhakaDateSchema,
    format: z.enum(REPORT_FORMATS).default('xlsx'),
  })
  .superRefine(checkReportRange)
  .meta({ id: 'ReportQuery' });
export type ReportQuery = z.output<typeof reportQuerySchema>;

// ── Messages ────────────────────────────────────────────────────────────

export const REPORT_ERROR_MESSAGES = {
  REPORT_TOO_LARGE: `রিপোর্টে ${REPORT_MAX_ROWS}-এর বেশি সারি হচ্ছে, তারিখের সীমা ছোট করুন`,
} as const satisfies Partial<Record<ApiErrorCode, string>>;
