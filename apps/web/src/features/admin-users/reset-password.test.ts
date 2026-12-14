import {
  adminCustomerSchema,
  adminResetPasswordResponseSchema,
  adminWorkerSchema,
  bookingSchema,
  bookingSummarySchema,
  dataResponse,
  paginatedResponse,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { webSessionResponseSchema } from '@/features/auth/schemas';
import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

const ADMIN = '01300000100';
const CUSTOMER = '01300000101';

describe('password reset by an admin (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = async (phone: string, password = MOCK_PASSWORD) =>
    (
      await apiRequest(
        { url: '/auth/login', method: 'POST', data: { phone, password } },
        webSessionResponseSchema,
        client,
      )
    ).data.user;
  const reset = async (userId: string) =>
    (
      await apiRequest(
        { url: `/admin/users/${userId}/reset-password`, method: 'POST' },
        dataResponse(adminResetPasswordResponseSchema),
        client,
      )
    ).data.temporaryPassword;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn(ADMIN));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('lets a customer found through a booking back in, only with the temporary password', async () => {
    const list = await apiRequest(
      { url: '/admin/bookings', params: { q: CUSTOMER } },
      paginatedResponse(bookingSummarySchema),
      client,
    );
    const { data: booking } = await apiRequest(
      { url: `/bookings/${list.data[0]!.id}` },
      dataResponse(bookingSchema),
      client,
    );
    const password = await reset(booking.customer.id);

    await expect(signIn(CUSTOMER)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(await signIn(CUSTOMER, password)).toMatchObject({ mustChangePassword: true });
    await client.post('/me/password', { currentPassword: password, newPassword: 'mock-new-pass' });
    expect(await signIn(CUSTOMER, 'mock-new-pass')).toMatchObject({ mustChangePassword: false });
  });

  it('takes the worker’s account id, not the worker id', async () => {
    const { data: workers } = await apiRequest(
      { url: '/admin/workers', params: { q: '01300000102' } },
      z.object({ data: z.array(adminWorkerSchema) }),
      client,
    );
    const { id, userId } = workers[0]!;
    await expect(reset(id)).rejects.toMatchObject({ status: 404 });
    expect(await reset(userId)).toBeTruthy();
  });

  it('refuses the admin’s own account and everyone who is not an admin', async () => {
    const admin = await signIn(ADMIN);
    await expect(reset(admin.id)).rejects.toMatchObject({ status: 400 });
    const customer = await signIn(CUSTOMER);
    await expect(reset(customer.id)).rejects.toMatchObject({ status: 403 });
  });

  it('lists the customers for the admin, and finds one by phone', async () => {
    const all = await apiRequest(
      { url: '/admin/users' },
      paginatedResponse(adminCustomerSchema),
      client,
    );
    expect(all.data.length).toBeGreaterThan(0);
    expect(all.data.every((c) => c.phone !== undefined)).toBe(true);

    const found = await apiRequest(
      { url: '/admin/users', params: { q: CUSTOMER.slice(1) } },
      paginatedResponse(adminCustomerSchema),
      client,
    );
    expect(found.data).toHaveLength(1);
    expect(found.data[0]!.bookingCount).toBeGreaterThan(0);
  });

  it('refuses the customer list to a customer', async () => {
    await signIn(CUSTOMER);
    await expect(
      apiRequest({ url: '/admin/users' }, paginatedResponse(adminCustomerSchema), client),
    ).rejects.toMatchObject({ status: 403 });
  });
});
