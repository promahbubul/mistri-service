import { describe, expect, it } from 'vitest';

import {
  STATS_CHART_DAYS,
  STATS_CHART_MONTHS,
  adminStatsSchema,
  dhakaDateOf,
  lastDhakaDays,
  lastDhakaMonths,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const now = new Date('2026-12-12T10:00:00.000Z');

describe('stats buckets', () => {
  it('lists the last 30 Dhaka days ending today', () => {
    const days = lastDhakaDays(now, STATS_CHART_DAYS);
    expect(days).toHaveLength(30);
    expect(days[0]).toBe('2026-11-13');
    expect(days[29]).toBe('2026-12-12');
  });

  it('uses the Dhaka day late at night UTC', () => {
    const lateUtc = new Date('2026-12-12T19:00:00.000Z'); // 01:00 on the 13th in Dhaka
    expect(dhakaDateOf(lateUtc)).toBe('2026-12-13');
    expect(lastDhakaDays(lateUtc, 1)).toEqual(['2026-12-13']);
  });

  it('lists the last 6 months across a year boundary', () => {
    expect(lastDhakaMonths(now, STATS_CHART_MONTHS)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(lastDhakaMonths(new Date('2027-02-01T00:00:00.000Z'), 3)).toEqual([
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });
});

describe('adminStatsSchema', () => {
  it('parses the dashboard', () => {
    const stats = {
      cards: {
        todayBookings: 4,
        pendingBookings: 2,
        activeBookings: 5,
        pendingWorkerApplications: 3,
        commissionDueTotal: 120_000,
        commissionCollectedThisMonth: 60_000,
        pendingSettlements: 1,
        openComplaints: 0,
      },
      charts: {
        bookingsPerDay: [{ date: '2026-12-12', count: 4 }],
        commissionPerMonth: [{ month: '2026-12', amount: 24_000 }],
        bookingsBySkill: [
          {
            skill: {
              id: 1,
              slug: 'electrician',
              nameBn: 'ইলেকট্রিশিয়ান',
              nameEn: 'Electrician',
              icon: null,
              imageUrl: null,
              group: 'MISTRI',
              isRemote: false,
            },
            count: 4,
          },
        ],
      },
      generatedAt: now.toISOString(),
    };
    expect(adminStatsSchema.safeParse(stats).success).toBe(true);
    const badMonth = {
      ...stats,
      charts: { ...stats.charts, commissionPerMonth: [{ month: '2026-12-01', amount: 1 }] },
    };
    expect(adminStatsSchema.safeParse(badMonth).success).toBe(false);
  });
});

describe('OpenAPI', () => {
  it('registers /admin/stats', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/admin/stats',
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: adminStatsSchema } } },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toContain('AdminStats');
  });
});
