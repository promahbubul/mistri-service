import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  COMMISSION_ERROR_MESSAGES,
  COMMISSION_SETTING_KEYS,
  DEFAULT_COMMISSION_SETTINGS,
  adminCommissionsResponseSchema,
  adminListCommissionsQuerySchema,
  calculateCommission,
  canWaiveCommission,
  commissionSchema,
  commissionSettingsSchema,
  commissionsResponseSchema,
  effectiveCommissionRate,
  isCommissionOverdue,
  listCommissionsQuerySchema,
  updateCommissionSettingsBodySchema,
  waiveCommissionBodySchema,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const ID = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const DAY = 24 * 60 * 60_000;
const now = new Date('2026-12-31T00:00:00.000Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);
const limits = { dueLimitPoisha: 500_000, dueMaxDays: 30 };

describe('calculateCommission', () => {
  it('matches the story: ৳2,400 at 10% is ৳240', () => {
    expect(calculateCommission(240_000, 1_000)).toBe(24_000);
  });

  it('rounds to the nearest poisha, .5 up', () => {
    expect(calculateCommission(12_500, 850)).toBe(1_063); // 1062.5
    expect(calculateCommission(12_499, 850)).toBe(1_062); // 1062.415
    expect(calculateCommission(1, 1_000)).toBe(0); // 0.1
    expect(calculateCommission(5, 1_000)).toBe(1); // 0.5
  });

  it('handles zero and the full range', () => {
    expect(calculateCommission(0, 1_000)).toBe(0);
    expect(calculateCommission(240_000, 0)).toBe(0);
    expect(calculateCommission(240_000, 10_000)).toBe(240_000);
  });
});

describe('effectiveCommissionRate', () => {
  it('uses the skill rate when set, else the default', () => {
    expect(effectiveCommissionRate(800, 1_000)).toBe(800);
    expect(effectiveCommissionRate(0, 1_000)).toBe(0);
    expect(effectiveCommissionRate(null, 1_000)).toBe(1_000);
    expect(effectiveCommissionRate(undefined, 1_000)).toBe(1_000);
  });
});

describe('isCommissionOverdue', () => {
  it('is overdue above the amount limit', () => {
    expect(isCommissionOverdue({ dueTotal: 500_100, oldestDueAt: daysAgo(2) }, limits, now)).toBe(
      true,
    );
  });

  it('is overdue when the oldest due is older than the day limit', () => {
    expect(isCommissionOverdue({ dueTotal: 50_000, oldestDueAt: daysAgo(31) }, limits, now)).toBe(
      true,
    );
  });

  it('is not overdue exactly at both limits', () => {
    expect(isCommissionOverdue({ dueTotal: 500_000, oldestDueAt: daysAgo(30) }, limits, now)).toBe(
      false,
    );
  });

  it('is never overdue with nothing due', () => {
    expect(isCommissionOverdue({ dueTotal: 0, oldestDueAt: null }, limits, now)).toBe(false);
    expect(isCommissionOverdue({ dueTotal: 0, oldestDueAt: daysAgo(90) }, limits, now)).toBe(false);
  });

  it('accepts ISO strings', () => {
    expect(
      isCommissionOverdue({ dueTotal: 100, oldestDueAt: daysAgo(40).toISOString() }, limits, now),
    ).toBe(true);
  });
});

describe('canWaiveCommission', () => {
  it('only waives DUE commissions not waiting for verification', () => {
    expect(canWaiveCommission({ status: 'DUE', settlementStatus: null })).toBe(true);
    expect(canWaiveCommission({ status: 'DUE', settlementStatus: 'REJECTED' })).toBe(true);
    expect(canWaiveCommission({ status: 'DUE', settlementStatus: 'PENDING' })).toBe(false);
    expect(canWaiveCommission({ status: 'PAID', settlementStatus: 'VERIFIED' })).toBe(false);
    expect(canWaiveCommission({ status: 'WAIVED', settlementStatus: null })).toBe(false);
  });
});

describe('settings', () => {
  it('defaults match the seed keys', () => {
    expect(commissionSettingsSchema.parse(DEFAULT_COMMISSION_SETTINGS)).toEqual(
      DEFAULT_COMMISSION_SETTINGS,
    );
    expect(Object.keys(COMMISSION_SETTING_KEYS).sort()).toEqual(
      Object.keys(DEFAULT_COMMISSION_SETTINGS).sort(),
    );
    expect(COMMISSION_SETTING_KEYS.defaultRateBps).toBe('default_commission_rate_bps');
  });

  it('accepts the bounds', () => {
    for (const body of [
      { defaultRateBps: 0 },
      { defaultRateBps: 5_000 },
      { dueLimitPoisha: 0 },
      { dueLimitPoisha: 100_000_000 },
      { dueMaxDays: 1 },
      { dueMaxDays: 365 },
      { defaultRateBps: 850, dueMaxDays: 15 },
    ]) {
      expect(updateCommissionSettingsBodySchema.safeParse(body).success).toBe(true);
    }
  });

  it('rejects values outside the bounds, unknown keys and an empty body', () => {
    for (const body of [
      {},
      { defaultRateBps: 5_001 },
      { defaultRateBps: -1 },
      { defaultRateBps: 10.5 },
      { dueLimitPoisha: 100_000_001 },
      { dueLimitPoisha: 10.5 },
      { dueMaxDays: 0 },
      { dueMaxDays: 366 },
      { defaultRateBps: 1_000, extra: true },
    ]) {
      expect(updateCommissionSettingsBodySchema.safeParse(body).success).toBe(false);
    }
  });
});

describe('waiveCommissionBodySchema', () => {
  it('needs a trimmed reason of 1 to 255 characters', () => {
    expect(waiveCommissionBodySchema.parse({ reason: '  প্রথম মাস  ' })).toEqual({
      reason: 'প্রথম মাস',
    });
    expect(waiveCommissionBodySchema.safeParse({ reason: '   ' }).success).toBe(false);
    expect(waiveCommissionBodySchema.safeParse({}).success).toBe(false);
    expect(waiveCommissionBodySchema.safeParse({ reason: 'ক'.repeat(256) }).success).toBe(false);
  });
});

describe('list queries', () => {
  it('filter the worker list by status', () => {
    expect(listCommissionsQuerySchema.parse({ status: 'DUE' })).toEqual({
      status: 'DUE',
      limit: 20,
    });
    expect(listCommissionsQuerySchema.safeParse({ status: 'OPEN' }).success).toBe(false);
  });

  it('read overdueOnly as a real boolean', () => {
    expect(adminListCommissionsQuerySchema.parse({ overdueOnly: 'true' }).overdueOnly).toBe(true);
    expect(adminListCommissionsQuerySchema.parse({ overdueOnly: 'false' }).overdueOnly).toBe(false);
    expect(adminListCommissionsQuerySchema.safeParse({ overdueOnly: 'yes' }).success).toBe(false);
  });

  it('need from before to', () => {
    const from = '2026-12-01T00:00:00.000Z';
    const to = '2026-12-31T00:00:00.000Z';
    expect(adminListCommissionsQuerySchema.safeParse({ from, to }).success).toBe(true);
    expect(adminListCommissionsQuerySchema.safeParse({ from: to, to: from }).success).toBe(false);
    expect(adminListCommissionsQuerySchema.safeParse({ workerId: 'x' }).success).toBe(false);
  });
});

describe('responses', () => {
  const commission = {
    id: ID,
    bookingId: ID,
    bookingNo: 'B26-000123',
    skill: {
      id: 1,
      slug: 'electrician',
      nameBn: 'ইলেকট্রিশিয়ান',
      nameEn: 'Electrician',
      icon: 'zap',
      imageUrl: null,
      group: 'MISTRI',
      isRemote: false,
    },
    confirmedAt: '2026-12-01T10:00:00.000Z',
    baseAmount: 240_000,
    rateBps: 1_000,
    amount: 24_000,
    status: 'DUE',
    settlementStatus: null,
    createdAt: '2026-12-01T10:00:00.000Z',
  };

  it('parse the worker list with due totals', () => {
    expect(commissionSchema.safeParse(commission).success).toBe(true);
    expect(
      commissionsResponseSchema.safeParse({
        data: [commission],
        meta: {
          nextCursor: null,
          dueTotal: 24_000,
          dueCount: 1,
          oldestDueAt: commission.createdAt,
          overdue: false,
        },
      }).success,
    ).toBe(true);
  });

  it('parse the admin list with the worker and totals', () => {
    const row = {
      ...commission,
      worker: { id: ID, workerCode: 'M247-001', name: 'করিম', phone: '+8801700000000' },
    };
    expect(
      adminCommissionsResponseSchema.safeParse({
        data: [row],
        meta: { nextCursor: null, dueTotal: 24_000, paidTotal: 0, waivedTotal: 0 },
      }).success,
    ).toBe(true);
    expect(adminCommissionsResponseSchema.safeParse({ data: [commission], meta: {} }).success).toBe(
      false,
    );
  });
});

describe('error codes', () => {
  it('are registered and have Bangla messages', () => {
    for (const code of Object.keys(COMMISSION_ERROR_MESSAGES)) {
      expect(API_ERROR_CODES).toContain(code);
    }
  });
});

describe('OpenAPI', () => {
  it('exposes the commission schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/commissions',
      request: { query: listCommissionsQuerySchema },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: commissionsResponseSchema } },
        },
      },
    });
    registry.registerPath({
      method: 'get',
      path: '/admin/commissions',
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: adminCommissionsResponseSchema } },
        },
      },
    });
    registry.registerPath({
      method: 'post',
      path: '/admin/commissions/{id}/waive',
      request: {
        body: { content: { 'application/json': { schema: waiveCommissionBodySchema } } },
      },
      responses: { 200: { description: 'OK' } },
    });
    registry.registerPath({
      method: 'patch',
      path: '/admin/settings/commission',
      request: {
        body: { content: { 'application/json': { schema: updateCommissionSettingsBodySchema } } },
      },
      responses: {
        200: {
          description: 'OK',
          content: { 'application/json': { schema: commissionSettingsSchema } },
        },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(
      expect.arrayContaining([
        'CommissionsResponse',
        'Commission',
        'AdminCommissionsResponse',
        'AdminCommission',
        'WaiveCommissionBody',
        'UpdateCommissionSettingsBody',
        'CommissionSettings',
      ]),
    );
  });
});
