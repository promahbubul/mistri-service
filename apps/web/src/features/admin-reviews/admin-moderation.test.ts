import {
  adminAreaSchema,
  adminComplaintSchema,
  adminProductSchema,
  adminReviewSchema,
  announcementResultSchema,
  dataResponse,
  notificationsResponseSchema,
  paginatedResponse,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

const BASE = 'http://localhost/api/v1';
const server = setupServer(...createHandlers(BASE));
const client = createApiClient({ baseURL: BASE });
const ADMIN = '01300000100';
const CUSTOMER = '01300000101';
const MANAGER = '01300000107';
const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
const remove = (path: string) => client.delete(path);

describe('moderation by the staff (fake api)', () => {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn(ADMIN));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  const reviews = async (params: object = {}) =>
    (
      await apiRequest(
        { url: '/admin/reviews', params },
        paginatedResponse(adminReviewSchema),
        client,
      )
    ).data;

  it('hides a review and shows it again', async () => {
    const shown = (await reviews({ hidden: false }))[0]!;
    const hide = (hidden: boolean) =>
      apiRequest(
        { url: `/admin/reviews/${shown.id}`, method: 'PATCH', data: { hidden } },
        dataResponse(adminReviewSchema),
        client,
      );
    expect((await hide(true)).data.hiddenAt).not.toBeNull();
    expect(await reviews({ hidden: false })).toHaveLength(0);
    expect((await hide(false)).data.hiddenAt).toBeNull();
    expect((await reviews({ rating: 5 })).every((review) => review.rating === 5)).toBe(true);
  });

  it('sends one notice to every customer, and only for an admin', async () => {
    const body = { audience: 'CUSTOMER', title: 'অফিস বন্ধ', message: 'শুক্রবার অফিস বন্ধ থাকবে।' };
    const send = () =>
      apiRequest(
        { url: '/admin/notifications', method: 'POST', data: body },
        dataResponse(announcementResultSchema),
        client,
      );
    expect((await send()).data.recipients).toBeGreaterThan(0);

    await signIn(CUSTOMER);
    const mine = await apiRequest({ url: '/notifications' }, notificationsResponseSchema, client);
    expect(mine.data[0]).toMatchObject({ type: 'ANNOUNCEMENT', title: body.title });

    await signIn(MANAGER);
    await expect(send()).rejects.toMatchObject({ status: 403 });
  });

  it('deletes what nobody used and refuses the rest', async () => {
    await expect(remove('/admin/skills/1')).rejects.toMatchObject({ status: 409 });
    const town = await apiRequest(
      { url: '/admin/areas', method: 'POST', data: { nameBn: 'নতুন পৌরসভা', type: 'MUNICIPALITY' } },
      dataResponse(adminAreaSchema),
      client,
    );
    expect((await remove(`/admin/areas/${town.data.id}`)).status).toBe(204);
    const { data: products } = await apiRequest(
      { url: '/admin/products', params: { limit: 100 } },
      paginatedResponse(adminProductSchema),
      client,
    );
    const results = await Promise.allSettled(
      products.map(({ id }) => remove(`/admin/products/${id}`)),
    );
    // Some were ordered in the fake data, some never.
    expect(new Set(results.map((result) => result.status))).toEqual(
      new Set(['fulfilled', 'rejected']),
    );
  });

  it('finds a complaint by the booking or either person', async () => {
    const find = async (q: string) =>
      (
        await apiRequest(
          { url: '/admin/complaints', params: { q } },
          paginatedResponse(adminComplaintSchema),
          client,
        )
      ).data;
    const all = await find('0130000');
    const withBooking = all.find((complaint) => complaint.booking)!;
    const found = await find(withBooking.booking!.bookingNo.toLowerCase());
    expect(found.every((c) => c.booking?.id === withBooking.booking!.id)).toBe(true);
    expect(found.length).toBeGreaterThan(0);
    expect(await find('এমন কেউ নেই')).toEqual([]);
  });
});
