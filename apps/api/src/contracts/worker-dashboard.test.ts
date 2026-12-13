import { describe, expect, it } from 'vitest';

import {
  EARNINGS_MAX_RANGE_DAYS,
  currentDhakaMonth,
  daysInRange,
  dhakaDateSchema,
  dhakaDayRangeToUtc,
  dhakaMonthKey,
  earningsQuerySchema,
  earningsResponseSchema,
  resolveEarningsRange,
  sumEarnings,
  workerDashboardSchema,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const ID = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

describe('dhakaDateSchema', () => {
  it('accepts real calendar days', () => {
    for (const day of ['2026-12-01', '2028-02-29', '2026-12-31']) {
      expect(dhakaDateSchema.safeParse(day).success).toBe(true);
    }
  });

  it.each(['2026-02-30', '2026-13-01', '2026-12-1', '01-12-2026', '2026-12-01T00:00:00Z', ''])(
    'rejects %s',
    (day) => {
      expect(dhakaDateSchema.safeParse(day).success).toBe(false);
    },
  );
});

describe('Dhaka month and day bounds', () => {
  it('puts late-night UTC times into the next Dhaka month', () => {
    // 2026-11-30 18:30 UTC is 2026-12-01 00:30 in Dhaka.
    expect(dhakaMonthKey('2026-11-30T18:30:00.000Z')).toBe('2026-12');
    expect(dhakaMonthKey('2026-11-30T17:59:59.999Z')).toBe('2026-11');
    expect(dhakaMonthKey(new Date('2026-12-31T17:59:59.999Z'))).toBe('2026-12');
    expect(dhakaMonthKey(new Date('2026-12-31T18:00:00.000Z'))).toBe('2027-01');
  });

  it('finds the current Dhaka month, including leap February', () => {
    expect(currentDhakaMonth(new Date('2026-12-11T10:00:00.000Z'))).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(currentDhakaMonth(new Date('2026-11-30T18:30:00.000Z'))).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(currentDhakaMonth(new Date('2028-02-10T00:00:00.000Z'))).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    });
  });

  it('converts whole Dhaka days to UTC bounds, end exclusive', () => {
    const { start, end } = dhakaDayRangeToUtc('2026-12-01', '2026-12-31');
    expect(start.toISOString()).toBe('2026-11-30T18:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-31T18:00:00.000Z');
  });

  it('counts days with both ends included', () => {
    expect(daysInRange('2026-12-01', '2026-12-01')).toBe(1);
    expect(daysInRange('2026-12-01', '2026-12-31')).toBe(31);
    expect(daysInRange('2026-01-01', '2026-12-31')).toBe(365);
  });
});

describe('earningsQuerySchema', () => {
  it('accepts no dates or a valid range', () => {
    expect(earningsQuerySchema.parse({})).toEqual({});
    expect(earningsQuerySchema.parse({ from: '2026-12-01', to: '2026-12-01' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-01',
    });
    expect(earningsQuerySchema.safeParse({ from: '2026-01-01', to: '2027-01-01' }).success).toBe(
      true,
    ); // 366 days
  });

  it('rejects one date alone, a reversed range and more than 366 days', () => {
    expect(earningsQuerySchema.safeParse({ from: '2026-12-01' }).success).toBe(false);
    expect(earningsQuerySchema.safeParse({ to: '2026-12-01' }).success).toBe(false);
    expect(earningsQuerySchema.safeParse({ from: '2026-12-31', to: '2026-12-01' }).success).toBe(
      false,
    );
    const tooLong = earningsQuerySchema.safeParse({ from: '2026-01-01', to: '2027-01-02' });
    expect(tooLong.success).toBe(false);
    expect(tooLong.error?.issues[0]?.message).toContain(String(EARNINGS_MAX_RANGE_DAYS));
  });

  it('resolves to the current month when no dates are given', () => {
    const now = new Date('2026-12-11T10:00:00.000Z');
    expect(resolveEarningsRange({}, now)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(resolveEarningsRange({ from: '2026-10-01', to: '2026-10-15' }, now)).toEqual({
      from: '2026-10-01',
      to: '2026-10-15',
    });
  });
});

describe('sumEarnings', () => {
  it('sums gross, commission and net', () => {
    expect(
      sumEarnings([
        { finalAmount: 240_000, commission: 24_000 },
        { finalAmount: 150_000, commission: 15_000 },
        { finalAmount: 100_000, commission: 0 }, // waived
      ]),
    ).toEqual({ jobs: 3, gross: 490_000, commission: 39_000, net: 451_000 });
  });

  it('is all zero without jobs', () => {
    expect(sumEarnings([])).toEqual({ jobs: 0, gross: 0, commission: 0, net: 0 });
  });
});

describe('responses', () => {
  it('parse the dashboard', () => {
    const dashboard = {
      newBookings: 2,
      activeBookings: 1,
      completedJobs: 34,
      thisMonthEarnings: 1_305_000,
      commission: { dueTotal: 24_000, dueCount: 1, overdue: false },
      rating: { avgRating: 4.8, ratingCount: 20 },
      availability: 'ONLINE',
    };
    expect(workerDashboardSchema.safeParse(dashboard).success).toBe(true);
    expect(workerDashboardSchema.safeParse({ ...dashboard, newBookings: -1 }).success).toBe(false);
    expect(workerDashboardSchema.safeParse({ ...dashboard, thisMonthEarnings: 10.5 }).success).toBe(
      false,
    );
  });

  it('parse the earnings report', () => {
    const totals = { jobs: 6, gross: 1_450_000, commission: 145_000, net: 1_305_000 };
    const report = {
      range: { from: '2026-12-01', to: '2026-12-31' },
      summary: totals,
      months: [{ month: '2026-12', ...totals }],
      payments: [
        {
          id: ID,
          amount: 60_000,
          method: 'BKASH',
          trxId: 'TEST123',
          status: 'VERIFIED',
          createdAt: '2026-12-05T10:00:00.000Z',
          verifiedAt: '2026-12-05T12:00:00.000Z',
        },
      ],
    };
    expect(earningsResponseSchema.safeParse(report).success).toBe(true);
    const cash = { ...report, payments: [{ ...report.payments[0], method: 'CASH' }] };
    expect(earningsResponseSchema.safeParse(cash).success).toBe(false);
  });
});

describe('OpenAPI', () => {
  it('exposes the dashboard and earnings schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/workers/me/dashboard',
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: workerDashboardSchema } },
        },
      },
    });
    registry.registerPath({
      method: 'get',
      path: '/workers/me/earnings',
      request: { query: earningsQuerySchema },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: earningsResponseSchema } },
        },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'WorkerDashboard',
        'EarningsResponse',
        'EarningsTotals',
        'DhakaDate',
      ]),
    );
  });
});
