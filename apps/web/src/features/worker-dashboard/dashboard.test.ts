import {
  dataResponse,
  earningsResponseSchema,
  myWorkerProfileSchema,
  workerDashboardSchema,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

const BASE = 'http://localhost/api/v1';
const server = setupServer(...createHandlers(BASE));
const client = createApiClient({ baseURL: BASE });
const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
const dashboard = async () =>
  (await apiRequest({ url: '/workers/me/dashboard' }, dataResponse(workerDashboardSchema), client))
    .data;

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => signIn('01300000102'));
afterEach(() => resetMockDb());
afterAll(() => server.close());

describe('mock worker dashboard', () => {
  it('shows the same money as the earnings page', async () => {
    const earnings = await apiRequest(
      { url: '/workers/me/earnings' },
      dataResponse(earningsResponseSchema),
      client,
    );
    expect((await dashboard()).thisMonthEarnings).toBe(earnings.data.summary.net);
  });

  it('moves a booking from new to active when the worker accepts it', async () => {
    const before = await dashboard();
    const { data } = await client.get('/bookings', { params: { status: 'ASSIGNED' } });
    expect(before.newBookings).toBe(data.data.length);
    await client.post(`/bookings/${data.data[0].id}/accept`, {});
    expect(await dashboard()).toMatchObject({
      newBookings: before.newBookings - 1,
      activeBookings: before.activeBookings + 1,
    });
  });

  it('goes offline and back online', async () => {
    const set = (availability: string) =>
      apiRequest(
        { url: '/workers/me/availability', method: 'PATCH', data: { availability } },
        dataResponse(myWorkerProfileSchema),
        client,
      );
    expect((await set('OFFLINE')).data.availability).toBe('OFFLINE');
    expect((await dashboard()).availability).toBe('OFFLINE');
    expect((await set('ONLINE')).data.availability).toBe('ONLINE');
  });

  it('flags overdue commission', async () => {
    expect((await dashboard()).commission.overdue).toBe(false);
    await signIn('01300000105');
    expect((await dashboard()).commission).toMatchObject({ overdue: true, dueCount: 3 });
  });

  it('is only for approved workers', async () => {
    for (const phone of ['01300000104', '01300000106']) {
      await signIn(phone);
      await expect(dashboard()).rejects.toMatchObject({ code: 'WORKER_NOT_APPROVED' });
    }
  });
});
