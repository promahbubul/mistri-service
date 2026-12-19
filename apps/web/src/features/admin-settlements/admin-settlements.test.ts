import {
  adminCommissionsResponseSchema,
  commissionsResponseSchema,
  dataResponse,
  paginatedResponse,
  adminSettlementSchema,
  type ReviewSettlementBody,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { settlementJobs } from './jobs';

const BASE = 'http://mock.test/api/v1';
const server = setupServer(...createHandlers(BASE));
const client = createApiClient({ baseURL: BASE });

const ADMIN = '01300000100';
const KARIM = '01300000102';
const KARIM_TRX = 'BK9C3D5F7H';

const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
const list = (params: Record<string, unknown> = {}) =>
  apiRequest(
    { url: '/admin/settlements', params },
    paginatedResponse(adminSettlementSchema),
    client,
  );
const review = (id: string, body: ReviewSettlementBody) =>
  apiRequest(
    { url: `/admin/settlements/${id}/review`, method: 'POST', data: body },
    dataResponse(adminSettlementSchema),
    client,
  );
const workerCommissions = async (workerId: string) =>
  (
    await apiRequest(
      { url: '/admin/commissions', params: { workerId, limit: 100 } },
      adminCommissionsResponseSchema,
      client,
    )
  ).data;
const myCommissions = () => apiRequest({ url: '/commissions' }, commissionsResponseSchema, client);
const waitingPayment = async () =>
  (await list({ status: 'PENDING' })).data.find((s) => s.trxId === KARIM_TRX)!;

describe('admin settlements (fake api)', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn(ADMIN));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('lists every worker, filtered by status, and pages through', async () => {
    const pending = await list({ status: 'PENDING' });
    expect(new Set(pending.data.map((s) => s.workerId)).size).toBe(2);
    expect(pending.data.every((s) => s.status === 'PENDING')).toBe(true);

    const first = await list({ limit: 3 });
    const second = await list({ limit: 3, cursor: first.meta.nextCursor });
    const ids = [...first.data, ...second.data].map((s) => s.id);
    expect(new Set(ids).size).toBe((await list()).data.length);

    const one = await apiRequest(
      { url: `/admin/settlements/${ids[0]}` },
      dataResponse(adminSettlementSchema),
      client,
    );
    expect(one.data).toEqual(first.data[0]);
    expect(one.data.worker.id).toBe(one.data.workerId);
  });

  it('finds the worker and the jobs behind a payment', async () => {
    const payment = await waitingPayment();
    const rows = await workerCommissions(payment.workerId);
    const { worker, jobs, missing } = settlementJobs(payment, rows);
    expect(worker?.phone).toBe('+8801300000102');
    expect(jobs.reduce((total, job) => total + job.amount, 0)).toBe(payment.amount);
    expect(missing).toBe(0);
    // Older jobs than the api gave: counted, not hidden.
    const older = rows.filter((row) => row.id !== jobs[0]?.id);
    expect(settlementJobs(payment, older).missing).toBe(1);
  });

  it('marks the commissions paid for the worker once verified', async () => {
    const payment = await waitingPayment();
    const { data } = await review(payment.id, { decision: 'VERIFIED' });
    expect(data.status).toBe('VERIFIED');
    expect(data.verifiedAt).not.toBeNull();

    await signIn(KARIM);
    const covered = (await myCommissions()).data.filter((c) =>
      payment.commissionIds.includes(c.id),
    );
    expect(covered).toHaveLength(payment.commissionIds.length);
    expect(covered.every((c) => c.status === 'PAID')).toBe(true);
  });

  it('leaves the commissions due when rejected', async () => {
    const payment = await waitingPayment();
    const { data } = await review(payment.id, { decision: 'REJECTED', note: 'টাকা আসেনি' });
    expect(data).toMatchObject({ status: 'REJECTED', note: 'টাকা আসেনি' });

    await signIn(KARIM);
    const covered = (await myCommissions()).data.filter((c) =>
      payment.commissionIds.includes(c.id),
    );
    expect(covered.length).toBeGreaterThan(0);
    for (const c of covered) {
      expect(c).toMatchObject({ status: 'DUE', settlementStatus: 'REJECTED' });
    }
  });

  it('needs a reason to reject, and takes only one decision', async () => {
    const { id } = await waitingPayment();
    await expect(review(id, { decision: 'REJECTED', note: '  ' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    await review(id, { decision: 'VERIFIED' });
    await expect(review(id, { decision: 'REJECTED', note: 'ভুল' })).rejects.toMatchObject({
      status: 409,
      code: 'SETTLEMENT_ALREADY_REVIEWED',
    });
  });

  it('keeps workers out', async () => {
    await signIn(KARIM);
    await expect(list()).rejects.toMatchObject({ status: 403 });
  });
});
