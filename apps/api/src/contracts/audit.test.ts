import { describe, expect, it } from 'vitest';

import {
  AUDIT_ACTIONS,
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITIES,
  AUDIT_ENTITY_LABELS,
  BOOKING_ACTIONS,
  REDACTED,
  adminListAuditLogsQuerySchema,
  auditActionLabel,
  auditLogSchema,
  bookingAuditAction,
  redactAuditValue,
  workerAuditAction,
} from './index.ts';
import { createApiRegistry, generateOpenApiDocument } from './openapi.ts';

const ID = '0194a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const now = new Date('2026-12-12T10:00:00.000Z');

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

describe('OpenAPI', () => {
  it('registers /admin/audit-logs', () => {
    const registry = createApiRegistry();
    registry.registerPath({
      method: 'get',
      path: '/admin/audit-logs',
      request: { query: adminListAuditLogsQuerySchema },
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: auditLogSchema } } },
      },
    });
    const schemas = Object.keys(generateOpenApiDocument(registry).components?.schemas ?? {});
    expect(schemas).toEqual(expect.arrayContaining(['AuditLog', 'AuditEntity']));
  });
});
