import { describe, expect, it } from 'vitest';

import {
  API_ERROR_CODES,
  REPORT_COLUMNS,
  REPORT_CONTENT_TYPES,
  REPORT_ERROR_MESSAGES,
  REPORT_FORMATS,
  REPORT_TYPES,
  REPORT_TYPE_LABELS,
  bpsToPercent,
  poishaToTaka,
  reportFileName,
  reportQuerySchema,
} from './index.js';
import { createApiRegistry, generateOpenApiDocument } from './openapi.js';

const now = new Date('2026-12-12T10:00:00.000Z');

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
  it('registers /admin/reports/{type}', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/admin/reports/{type}',
      request: { query: reportQuerySchema },
      responses: { 200: { description: 'xlsx file' } },
    });
    const doc = generateOpenApiDocument(registry);
    const reportParams = (doc.paths?.['/admin/reports/{type}']?.get?.parameters ?? []).map(
      (parameter) => ('name' in parameter ? parameter.name : ''),
    );
    expect(reportParams).toEqual(expect.arrayContaining(['from', 'to', 'format']));
  });
});
