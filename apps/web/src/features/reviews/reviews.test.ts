import {
  bookingSummarySchema,
  createReviewBodySchema,
  dataResponse,
  myWorkerProfileSchema,
  notificationsResponseSchema,
  paginatedResponse,
  reviewSchema,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

describe('POST /bookings/:id/review (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const bookingIn = async (status: string) =>
    (
      await apiRequest(
        { url: '/bookings', params: { status } },
        paginatedResponse(bookingSummarySchema),
        client,
      )
    ).data[0]!.id;
  const review = async (id: string, data: unknown) =>
    (
      await apiRequest(
        { url: `/bookings/${id}/review`, method: 'POST', data },
        dataResponse(reviewSchema),
        client,
      )
    ).data;
  const worker = async () =>
    (await apiRequest({ url: '/workers/me' }, dataResponse(myWorkerProfileSchema), client)).data;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000101'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('needs at least one star', () => {
    expect(createReviewBodySchema.safeParse({ rating: 0, comment: '' }).success).toBe(false);
  });

  it('counts for the worker, who is told', async () => {
    await signIn('01300000102');
    const { ratingCount } = await worker();
    await signIn('01300000101');
    const id = await bookingIn('CONFIRMED');
    expect(await review(id, { rating: 4, comment: ' ' })).toMatchObject({
      bookingId: id,
      rating: 4,
      comment: null,
    });
    await signIn('01300000102');
    expect((await worker()).ratingCount).toBe(ratingCount + 1);
    const { data } = await apiRequest(
      { url: '/notifications' },
      notificationsResponseSchema,
      client,
    );
    expect(data[0]).toMatchObject({ type: 'REVIEW_RECEIVED', data: { bookingId: id } });
  });

  it('is given once, and only for a confirmed job of one’s own', async () => {
    const id = await bookingIn('CONFIRMED');
    await review(id, { rating: 5 });
    await expect(review(id, { rating: 1 })).rejects.toMatchObject({
      code: 'REVIEW_ALREADY_EXISTS',
    });
    await expect(review(await bookingIn('COMPLETED'), { rating: 5 })).rejects.toMatchObject({
      code: 'REVIEW_NOT_ALLOWED',
    });
    await signIn('01300000103');
    await expect(review(id, { rating: 5 })).rejects.toMatchObject({ code: 'BOOKING_NOT_FOUND' });
    await signIn('01300000102');
    await expect(review(id, { rating: 5 })).rejects.toMatchObject({ status: 403 });
  });
});
