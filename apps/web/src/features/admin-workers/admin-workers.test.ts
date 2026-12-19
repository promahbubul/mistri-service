import {
  adminWorkerSchema,
  dataResponse,
  paginatedResponse,
  workerNidResponseSchema,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { ACTION_PATHS, adminActions, searchText, type AdminWorkerAction } from './actions';

describe('admin worker helpers', () => {
  it('turns typed text into something the api can find', () => {
    expect(searchText('  ')).toBeUndefined();
    expect(searchText(' রফিক মিয়া ')).toBe('রফিক মিয়া');
    expect(searchText('০১৩০০-০০০ ১০৫')).toBe('01300000105');
    expect(searchText('+88 01300-000105')).toBe('+8801300000105');
    // A worker code keeps its dash.
    expect(searchText('M247-০০১')).toBe('M247-001');
    expect(searchText('247-001')).toBe('247-001');
  });

  it('offers only what the state machine allows', () => {
    expect(adminActions('PENDING_VERIFICATION')).toEqual(['APPROVE', 'REJECT', 'BLOCK']);
    expect(adminActions('APPROVED')).toEqual(['SUSPEND', 'BLOCK']);
    expect(adminActions('SUSPENDED')).toEqual(['REINSTATE', 'BLOCK']);
    expect(adminActions('BLOCKED')).toEqual(['UNBLOCK']);
  });
});

describe('admin workers (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const list = async (params: Record<string, unknown> = {}) =>
    (
      await apiRequest(
        { url: '/admin/workers', params },
        paginatedResponse(adminWorkerSchema),
        client,
      )
    ).data;
  const change = async (id: string, action: AdminWorkerAction, reason?: string) =>
    (
      await apiRequest(
        {
          url: `/admin/workers/${id}/${ACTION_PATHS[action]}`,
          method: 'POST',
          data: reason === undefined ? undefined : { reason },
        },
        dataResponse(adminWorkerSchema),
        client,
      )
    ).data;
  const byPhone = async (phone: string) => (await list({ q: phone }))[0]!;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('filters by status and finds by name, phone or code', async () => {
    const waiting = await list({ status: 'PENDING_VERIFICATION' });
    expect(waiting.map((w) => w.phone)).toEqual(['+8801300000106']);
    expect((await list({ q: 'রফিক' })).map((w) => w.phone)).toEqual(['+8801300000105']);
    const found = await byPhone('01300000102');
    expect((await list({ q: found.workerCode })).map((w) => w.id)).toEqual([found.id]);
    expect(await list({ q: 'এমন কেউ নেই' })).toEqual([]);
  });

  it('approves with a new worker code, and the worker can then work', async () => {
    const codes = (await list()).map((w) => w.workerCode);
    const { id } = await byPhone('01300000106');
    const approved = await change(id, 'APPROVE');
    expect(approved).toMatchObject({ status: 'APPROVED', rejectionReason: null });
    expect(approved.approvedAt).not.toBeNull();
    expect(approved.workerCode).not.toBeNull();
    expect(codes).not.toContain(approved.workerCode);

    await signIn('01300000106');
    expect((await client.get('/commissions')).status).toBe(200);
  });

  it('needs a reason to reject, and the worker sees it', async () => {
    const { id } = await byPhone('01300000106');
    await expect(change(id, 'REJECT', ' ')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await change(id, 'REJECT', 'ছবি ঝাপসা');
    await signIn('01300000106');
    const { data } = await client.get('/workers/me');
    expect(data.data).toMatchObject({ status: 'REJECTED', rejectionReason: 'ছবি ঝাপসা' });
  });

  it('suspends and reinstates, keeping the code', async () => {
    const { id, workerCode } = await byPhone('01300000102');
    expect(await change(id, 'SUSPEND', 'বকেয়া')).toMatchObject({
      status: 'SUSPENDED',
      availability: 'OFFLINE',
    });
    await expect(change(id, 'SUSPEND', 'বকেয়া')).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
    });
    expect(await change(id, 'REINSTATE')).toMatchObject({ status: 'APPROVED', workerCode });
  });

  it('blocks for good: no way back and no login', async () => {
    const { id } = await byPhone('01300000105');
    await change(id, 'BLOCK', 'প্রতারণা');
    await expect(change(id, 'REINSTATE')).rejects.toMatchObject({ status: 409 });
    await expect(signIn('01300000105')).rejects.toMatchObject({ code: 'USER_BLOCKED' });
  });

  it('shows the NID to an admin only', async () => {
    const { id } = await byPhone('01300000106');
    const nid = () =>
      apiRequest(
        { url: `/admin/workers/${id}/nid` },
        dataResponse(workerNidResponseSchema),
        client,
      );
    expect((await nid()).data.nidNumber).toMatch(/^\d{10}$/);
    await signIn('01300000102');
    await expect(nid()).rejects.toMatchObject({ status: 403 });
    await expect(list()).rejects.toMatchObject({ status: 403 });
  });
});
