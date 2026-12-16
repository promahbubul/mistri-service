import { describe, expect, it } from 'vitest';

import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
  DELIVERY_METHODS,
  DELIVERY_METHOD_LABELS,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PRODUCT_UNITS,
  SKILL_GROUPS,
  SKILL_GROUP_LABELS,
  PRODUCT_UNIT_LABELS,
  bdPhoneSchema,
  errorResponseSchema,
  formatPhoneLocal,
  formatTaka,
  paginatedResponse,
  paginationQuerySchema,
  poishaSchema,
  toBanglaDigits,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';
import { z } from 'zod';

describe('bdPhoneSchema', () => {
  it.each([
    ['01712345678', '+8801712345678'],
    ['8801712345678', '+8801712345678'],
    ['+8801712345678', '+8801712345678'],
    ['017-1234 5678', '+8801712345678'],
    ['01312345678', '+8801312345678'],
  ])('normalises %s → %s', (input, expected) => {
    expect(bdPhoneSchema.parse(input)).toBe(expected);
  });

  it.each(['01212345678', '0171234567', '017123456789', '+8811712345678', 'abc', ''])(
    'rejects %s',
    (input) => {
      expect(bdPhoneSchema.safeParse(input).success).toBe(false);
    },
  );

  it('returns a Bangla error message', () => {
    const result = bdPhoneSchema.safeParse('123');
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain('মোবাইল নম্বর');
  });
});

describe('poishaSchema', () => {
  it('accepts integer poisha and rejects floats and negatives', () => {
    expect(poishaSchema.parse(240000)).toBe(240000);
    expect(poishaSchema.safeParse(24.5).success).toBe(false);
    expect(poishaSchema.safeParse(-1).success).toBe(false);
  });
});

describe('paginationQuerySchema', () => {
  it('defaults limit to 20 and coerces strings from the query string', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(paginationQuerySchema.parse({ limit: '50', cursor: 'abc' })).toEqual({
      limit: 50,
      cursor: 'abc',
    });
  });

  it('caps limit at 100', () => {
    expect(paginationQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
  });
});

describe('response envelopes', () => {
  it('paginatedResponse wraps items and nextCursor', () => {
    const schema = paginatedResponse(z.object({ id: z.string() }));
    expect(schema.parse({ data: [{ id: 'a' }], meta: { nextCursor: null } })).toBeTruthy();
  });

  it('errorResponseSchema matches the AGENTS.md format', () => {
    expect(
      errorResponseSchema.parse({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'ভুল ইনপুট',
          details: [{ path: 'phone', message: 'x' }],
        },
      }),
    ).toBeTruthy();
  });
});

describe('formatTaka', () => {
  it.each([
    [0, '৳০'],
    [240000, '৳২,৪০০'],
    [6000000, '৳৬০,০০০'],
    [12000000, '৳১,২০,০০০'],
    [6000050, '৳৬০,০০০.৫০'],
    [-24000, '-৳২৪০'],
  ])('%i poisha → %s', (poisha, expected) => {
    expect(formatTaka(poisha)).toBe(expected);
  });

  it('can keep Latin digits', () => {
    expect(formatTaka(12000000, { banglaDigits: false })).toBe('৳1,20,000');
  });

  it('rejects non-integer poisha', () => {
    expect(() => formatTaka(1.5)).toThrow(TypeError);
  });
});

describe('small helpers', () => {
  it('toBanglaDigits', () => {
    expect(toBanglaDigits('M247-001')).toBe('M২৪৭-০০১');
  });

  it('formatPhoneLocal', () => {
    expect(formatPhoneLocal('+8801712345678')).toBe('01712345678');
  });

  it('every booking status has a Bangla label', () => {
    for (const status of BOOKING_STATUSES) expect(BOOKING_STATUS_LABELS[status]).toBeTruthy();
  });

  it('every shop enum value has a Bangla label', () => {
    for (const status of ORDER_STATUSES) expect(ORDER_STATUS_LABELS[status]).toBeTruthy();
    for (const method of DELIVERY_METHODS) expect(DELIVERY_METHOD_LABELS[method]).toBeTruthy();
    for (const unit of PRODUCT_UNITS) expect(PRODUCT_UNIT_LABELS[unit]).toBeTruthy();
    expect(PRODUCT_UNIT_LABELS.BAG).toBe('বস্তা');
  });

  it('every skill group has a Bangla label', () => {
    for (const group of SKILL_GROUPS) expect(SKILL_GROUP_LABELS[group]).toBeTruthy();
  });
});

describe('openapi', () => {
  it('generates an OpenAPI 3.1 document with shared components and registered paths', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/workers',
      request: { query: paginationQuerySchema },
      responses: {
        200: {
          description: 'OK',
          content: {
            'application/json': { schema: paginatedResponse(z.object({ id: z.string() })) },
          },
        },
        400: {
          description: 'Bad request',
          content: { 'application/json': { schema: errorResponseSchema } },
        },
      },
    });

    const doc = generateOpenApiDocument(registry);

    expect(doc.openapi).toBe('3.1.0');
    expect(doc.components?.schemas).toHaveProperty('ErrorResponse');
    expect(doc.components?.securitySchemes).toHaveProperty('bearerAuth');
    expect(
      doc.paths?.['/workers']?.get?.parameters?.map((p) => ('name' in p ? p.name : '')),
    ).toEqual(['cursor', 'limit']);
  });
});
