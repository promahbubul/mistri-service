import {
  adminCommissionSchema,
  adminCommissionsResponseSchema,
  canWaiveCommission,
  commissionsResponseSchema,
  dataResponse,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { filterParams, type CommissionFilter } from './filters';

const BASE = 'http://localhost/api/v1';
const server = setupServer(...createHandlers(BASE));
const client = createApiClient({ baseURL: BASE });

const ADMIN = '01300000100';
const KARIM = '01300000102';
const RAFIQ_E164 = '+8801300000105';

const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
const list = (filter: CommissionFilter = 'ALL', params: Record<string, unknown> = {}) =>
  apiRequest(
    { url: '/admin/commissions', params: { ...filterParams(filter), ...params } },
    adminCommissionsResponseSchema,
    client,
  );
const waive = (id: string, reason: string) =>
  apiRequest(
    { url: `/admin/commissions/${id}/waive`, method: 'POST', data: { reason } },
    dataResponse(adminCommissionSchema),
    client,
  );
const sum = (rows: readonly { amount: number }[]) => rows.reduce((t, row) => t + row.amount, 0);

describe('admin commissions (fake api)', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn(ADMIN));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('totals every row of the filter, not only the page', async () => {
    const everything = await list();
    const page = await list('ALL', { limit: 2 });
    expect(page.data).toHaveLength(2);
    expect(page.meta).toMatchObject({
      dueTotal: sum(everything.data.filter((c) => c.status === 'DUE')),
      paidTotal: sum(everything.data.filter((c) => c.status === 'PAID')),
      waivedTotal: sum(everything.data.filter((c) => c.status === 'WAIVED')),
    });
  });

  it('filters by status, overdue workers and one worker', async () => {
    const paid = await list('PAID');
    expect(paid.data.length).toBeGreaterThan(0);
    expect(paid.data.every((c) => c.status === 'PAID')).toBe(true);

    const overdue = await list('OVERDUE');
    expect(overdue.data.length).toBeGreaterThan(0);
    expect(overdue.data.every((c) => c.status === 'DUE' && c.worker.phone === RAFIQ_E164)).toBe(
      true,
    );

    const one = await list('ALL', { workerId: overdue.data[0]?.worker.id });
    expect(new Set(one.data.map((c) => c.worker.phone))).toEqual(new Set([RAFIQ_E164]));
  });

  it('waives a due, and the worker owes that much less', async () => {
    await signIn(KARIM);
    const mine = () => apiRequest({ url: '/commissions' }, commissionsResponseSchema, client);
    const before = (await mine()).meta.dueTotal;

    await signIn(ADMIN);
    const due = (await list('DUE')).data.find(
      (c) => canWaiveCommission(c) && c.worker.phone !== RAFIQ_E164,
    )!;
    expect((await waive(due.id, 'গ্রাহক টাকা দেননি')).data.status).toBe('WAIVED');

    await signIn(KARIM);
    expect((await mine()).meta.dueTotal).toBe(before - due.amount);
  });

  it('needs a reason, and refuses one that is paid or waiting for a check', async () => {
    const { data } = await list();
    const due = data.find(canWaiveCommission)!;
    await expect(waive(due.id, '  ')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    const waiting = data.find((c) => c.settlementStatus === 'PENDING')!;
    const paid = data.find((c) => c.status === 'PAID')!;
    for (const { id } of [waiting, paid]) {
      await expect(waive(id, 'কারণ')).rejects.toMatchObject({
        status: 409,
        code: 'COMMISSION_NOT_DUE',
      });
    }
  });

  it('keeps workers out', async () => {
    await signIn(KARIM);
    await expect(list()).rejects.toMatchObject({ status: 403 });
  });
});
