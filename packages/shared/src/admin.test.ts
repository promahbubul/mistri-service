import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  AUDIT_ACTIONS,
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITIES,
  AUDIT_ENTITY_LABELS,
  BOOKING_ACTIONS,
  REDACTED,
  REPORT_COLUMNS,
  REPORT_CONTENT_TYPES,
  REPORT_ERROR_MESSAGES,
  REPORT_FORMATS,
  REPORT_TYPES,
  REPORT_TYPE_LABELS,
  STATS_CHART_DAYS,
  STATS_CHART_MONTHS,
  adminListAuditLogsQuerySchema,
  adminStatsSchema,
  auditActionLabel,
  auditLogSchema,
  bookingAuditAction,
  bpsToPercent,
  dhakaDateOf,
  lastDhakaDays,
  lastDhakaMonths,
  poishaToTaka,
  redactAuditValue,
  reportFileName,
  reportQuerySchema,
  workerAuditAction,
} from './index.js';
import { createApiRegistry, generateOpenApiDocument } from './openapi.js';

const ID = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const now = new Date('2026-12-12T10:00:00.000Z');

// ── Audit ───────────────────────────────────────────────────────────────

describe('audit actions', () => {
  it('match the names the api writes', () => {
    expect(bookingAuditAction('ASSIGN')).toBe('BOOKING_ASSIGN');
    expect(workerAuditAction('APPROVE')).toBe('WORKER_APPROVE');
    for (const action of BOOKING_ACTIONS)
      expect(AUDIT_ACTIONS).toContain(bookingAuditAction(action));
    for (const name of [
      'USER_PASSWORD_RESET',
      'WORKER_NID_VIEWED',
      'WORKER_REAPPLIED',
      'COMMISSION_CREATED',
      'SETTING_UPDATED',
      'REVIEW_CREATED',
      'COMMISSION_WAIVED',
      'COMPLAINT_STATUS_CHANGED',
    ]) {
      expect(AUDIT_ACTIONS).toContain(name);
    }
    expect(AUDIT_ACTIONS).not.toContain('WORKER_REAPPLY');
  });

  it('fit the column and have Bangla labels', () => {
    expect(new Set(AUDIT_ACTIONS).size).toBe(AUDIT_ACTIONS.length);
    for (const action of AUDIT_ACTIONS) {
      expect(action.length).toBeLessThanOrEqual(50);
      expect(AUDIT_ACTION_LABELS[action]).toBeTruthy();
    }
    for (const entity of AUDIT_ENTITIES) expect(AUDIT_ENTITY_LABELS[entity]).toBeTruthy();
  });

  it('shows unknown actions as they are', () => {
    expect(auditActionLabel('WORKER_NID_VIEWED')).toBe('NID দেখা');
    expect(auditActionLabel('OLD_ACTION')).toBe('OLD_ACTION');
  });
});

describe('redactAuditValue', () => {
  it('hides passwords, NID and tokens at any depth', () => {
    const value = {
      name: 'করিম',
      passwordHash: '$2b$10$abc',
      mustChangePassword: true,
      nidNumberEnc: 'cipher',
      nidFrontKey: 'nid/abc',
      worker: { nidNumberHash: 'hash', experienceYears: 5 },
      tokens: [{ tokenHash: 'x' }],
      items: [{ refreshToken: 'y', ok: 1 }],
      clientSecret: 's',
    };
    expect(redactAuditValue(value)).toEqual({
      name: 'করিম',
      passwordHash: REDACTED,
      mustChangePassword: true,
      nidNumberEnc: REDACTED,
      nidFrontKey: REDACTED,
      worker: { nidNumberHash: REDACTED, experienceYears: 5 },
      tokens: REDACTED,
      items: [{ refreshToken: REDACTED, ok: 1 }],
      clientSecret: REDACTED,
    });
  });

  it('keeps plain values and does not change the input', () => {
    expect(redactAuditValue(null)).toBeNull();
    expect(redactAuditValue(5)).toBe(5);
    const input = { password: 'x' };
    redactAuditValue(input);
    expect(input.password).toBe('x');
  });
});

describe('audit log list', () => {
  it('filters by entity, actor and time', () => {
    expect(
      adminListAuditLogsQuerySchema.safeParse({
        entity: 'Worker',
        entityId: ID,
        actorId: ID,
        action: 'WORKER_APPROVE',
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-12T00:00:00.000Z',
      }).success,
    ).toBe(true);
    expect(adminListAuditLogsQuerySchema.safeParse({ entity: 'Unknown' }).success).toBe(false);
    expect(
      adminListAuditLogsQuerySchema.safeParse({
        from: '2026-12-12T00:00:00.000Z',
        to: '2026-12-01T00:00:00.000Z',
      }).success,
    ).toBe(false);
  });

  it('parses a row with a system actor', () => {
    expect(
      auditLogSchema.safeParse({
        id: ID,
        actor: null,
        action: 'COMMISSION_CREATED',
        entity: 'Commission',
        entityId: ID,
        before: null,
        after: { amount: 24_000 },
        ip: null,
        userAgent: null,
        createdAt: now.toISOString(),
      }).success,
    ).toBe(true);
  });
});

// ── Stats ───────────────────────────────────────────────────────────────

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

// ── Reports ─────────────────────────────────────────────────────────────

describe('reports', () => {
  it('every type has a label and unique columns with Bangla headers', () => {
    for (const type of REPORT_TYPES) {
      expect(REPORT_TYPE_LABELS[type]).toBeTruthy();
      const keys = REPORT_COLUMNS[type].map((column) => column.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const column of REPORT_COLUMNS[type]) expect(column.header).toBeTruthy();
    }
  });

  it('never puts a NID column in a report', () => {
    for (const type of REPORT_TYPES) {
      for (const column of REPORT_COLUMNS[type])
        expect(column.key.toLowerCase()).not.toContain('nid');
    }
  });

  it('offers Excel only for now', () => {
    expect(REPORT_FORMATS).toEqual(['xlsx']);
    expect(REPORT_CONTENT_TYPES.xlsx).toContain('spreadsheetml');
  });

  it('validates the range and defaults to xlsx', () => {
    expect(reportQuerySchema.parse({ from: '2026-12-01', to: '2026-12-31' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
      format: 'xlsx',
    });
    expect(reportQuerySchema.safeParse({ from: '2026-12-01' }).success).toBe(false);
    expect(reportQuerySchema.safeParse({ from: '2026-12-31', to: '2026-12-01' }).success).toBe(
      false,
    );
    expect(reportQuerySchema.safeParse({ from: '2026-01-01', to: '2027-01-02' }).success).toBe(
      false,
    );
    expect(
      reportQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31', format: 'pdf' }).success,
    ).toBe(false);
  });

  it('formats cells and file names', () => {
    expect(poishaToTaka(240_000)).toBe(2_400);
    expect(bpsToPercent(1_000)).toBe(10);
    expect(reportFileName('bookings', '2026-12-01', '2026-12-31', 'xlsx')).toBe(
      'mistri247-bookings-2026-12-01_2026-12-31.xlsx',
    );
  });

  it('has a registered error code with a Bangla message', () => {
    expect(API_ERROR_CODES).toContain('REPORT_TOO_LARGE');
    expect(REPORT_ERROR_MESSAGES.REPORT_TOO_LARGE).toContain('তারিখ');
  });
});

describe('OpenAPI', () => {
  it('exposes the admin schemas as components', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/admin/stats',
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: adminStatsSchema } } },
      },
    });
    registry.registerPath({
      method: 'get',
      path: '/admin/audit-logs',
      request: { query: adminListAuditLogsQuerySchema },
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: auditLogSchema } } },
      },
    });
    registry.registerPath({
      method: 'get',
      path: '/admin/reports/{type}',
      request: { query: reportQuerySchema },
      responses: { 200: { description: 'xlsx file' } },
    });
    const doc = generateOpenApiDocument(registry);
    const schemas = Object.keys(doc.components?.schemas ?? {});
    expect(schemas).toEqual(expect.arrayContaining(['AdminStats', 'AuditLog', 'AuditEntity']));
    const reportParams = (doc.paths?.['/admin/reports/{type}']?.get?.parameters ?? []).map(
      (parameter) => ('name' in parameter ? parameter.name : ''),
    );
    expect(reportParams).toEqual(expect.arrayContaining(['from', 'to', 'format']));
  });
});
