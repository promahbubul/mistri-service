import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  auditLogSchema,
  BOOKING_STATUS_LABELS,
  MOBILE_WALLET_ACCOUNT_TYPE_LABELS,
  paginatedResponse,
  REDACTED,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD } from '@/mocks/handlers';

import { actionsOf, auditChanges, entityHref, entityIdLabel } from './entries';

describe('audit changes', () => {
  it('shows what changed in Bangla and leaves out what did not', () => {
    const before = { status: 'PENDING', workerId: 'w1', price: 4_500, commissionRateBps: 1_000 };
    const after = { status: 'ASSIGNED', workerId: 'w1', price: 4_850, commissionRateBps: null };
    const { PENDING, ASSIGNED } = BOOKING_STATUS_LABELS;
    expect(auditChanges({ entity: 'Booking', before, after })).toEqual([
      { key: 'status', label: 'অবস্থা', before: PENDING, after: ASSIGNED },
      { key: 'price', label: 'দাম', before: '৳৪৫', after: '৳৪৮.৫০' },
      { key: 'commissionRateBps', label: 'কমিশনের হার', before: '১০%', after: 'নেই' },
    ]);
  });

  it('keeps what is known on one side only', () => {
    const changes = auditChanges({
      entity: 'Commission',
      before: { amount: 12_000 },
      after: { reason: 'ভুল হিসাব' },
    });
    expect(changes).toEqual([
      { key: 'amount', label: 'টাকা', before: '৳১২০' },
      { key: 'reason', label: 'কারণ', after: 'ভুল হিসাব' },
    ]);
    expect(auditChanges({ entity: 'Worker', before: null, after: null })).toEqual([]);
  });

  it('opens objects inside objects and shows unknown names as they are', () => {
    const changes = auditChanges({
      entity: 'AppSetting',
      before: { BKASH: { type: 'PERSONAL' } },
      after: {
        BKASH: { type: 'AGENT' },
        constructor: 'x',
        lockedUntil: '2026-12-12T09:30:00.000Z',
      },
    });
    expect(changes.map(({ label, after }) => [label, after])).toEqual([
      ['বিকাশ · ধরন', MOBILE_WALLET_ACCOUNT_TYPE_LABELS.AGENT],
      ['constructor', 'x'],
      ['লক থাকবে', '১২ ডিসেম্বর ২০২৬, বিকাল ৩:৩০'],
    ]);
  });

  it('never shows a secret, even if the api forgot to hide it', () => {
    const after = { passwordHash: 'abc', worker: { nidNumber: '123' } };
    const changes = auditChanges({ entity: 'User', before: null, after });
    expect(changes.map((change) => change.after)).toEqual([REDACTED, REDACTED]);
  });
});

describe('audit filters', () => {
  it('puts every action under exactly one entity', () => {
    const all = AUDIT_ENTITIES.flatMap((entity) => actionsOf(entity));
    expect([...all].sort()).toEqual([...AUDIT_ACTIONS].sort());
    expect(actionsOf('CommissionSettlement')).toContain('SETTLEMENT_VERIFIED');
    expect(actionsOf(undefined)).toEqual(AUDIT_ACTIONS);
  });

  it('links only to what has a page', () => {
    expect(entityHref({ entity: 'Order', entityId: 'o1' })).toBe('/admin/orders/o1');
    expect(entityHref({ entity: 'Skill', entityId: '2' })).toBeUndefined();
    expect(entityIdLabel({ entity: 'AppSetting', entityId: 'shop' })).toBe('শপ');
  });
});

describe('audit log (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const list = (params: object) =>
    apiRequest({ url: '/admin/audit-logs', params }, paginatedResponse(auditLogSchema), client);

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterAll(() => server.close());

  it('pages newest first and filters', async () => {
    await signIn('01300000100');
    const first = await list({ limit: 20 });
    const second = await list({ limit: 20, cursor: first.meta.nextCursor });
    expect(second.meta.nextCursor).toBeNull();
    const times = [...first.data, ...second.data].map((log) => log.createdAt);
    expect(times).toEqual([...times].sort().reverse());

    const bookings = await list({ entity: 'Booking', action: 'BOOKING_ASSIGN' });
    expect(bookings.data).toHaveLength(1);
    const { entityId, actor } = bookings.data[0]!;
    expect((await list({ entity: 'Booking', entityId })).data).toHaveLength(3);
    const byActor = await list({ actorId: actor?.id, limit: 50 });
    expect(new Set(byActor.data.map((log) => log.actor?.id))).toEqual(new Set([actor?.id]));
  });

  it('keeps everyone else out', async () => {
    await signIn('01300000102');
    await expect(list({})).rejects.toMatchObject({ status: 403 });
  });
});
