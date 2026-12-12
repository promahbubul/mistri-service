import {
  adminComplaintSchema,
  bookingSummarySchema,
  complaintSchema,
  dataResponse,
  paginatedResponse,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { canReportProblem, complaintFormSchema, toComplaintBody } from './complaints';

describe('complaint form', () => {
  it('leaves the booking out of a general complaint', () => {
    const description = 'অ্যাপে টাকার হিসাব মিলছে না';
    const general = complaintFormSchema.parse({ bookingId: '', description: ` ${description} ` });
    expect(toComplaintBody(general)).toEqual({ bookingId: undefined, description });
    expect(toComplaintBody({ bookingId: 'x', description }).bookingId).toBe('x');
  });

  it('asks for more than a word', () => {
    expect(complaintFormSchema.safeParse({ bookingId: '', description: 'খারাপ' }).success).toBe(
      false,
    );
  });
});

describe('canReportProblem', () => {
  it('leaves a finished job to the dispute button', () => {
    expect(canReportProblem({ status: 'COMPLETED', actions: ['DISPUTE'] }, 'CUSTOMER')).toBe(false);
    expect(canReportProblem({ status: 'DISPUTED', actions: [] }, 'CUSTOMER')).toBe(false);
    expect(canReportProblem({ status: 'CONFIRMED', actions: [] }, 'CUSTOMER')).toBe(true);
  });

  it('is for the two sides of the booking only', () => {
    expect(canReportProblem({ status: 'DISPUTED', actions: [] }, 'WORKER')).toBe(true);
    expect(canReportProblem({ status: 'PENDING', actions: [] }, 'WORKER')).toBe(false);
    expect(canReportProblem({ status: 'CONFIRMED', actions: [] }, 'ADMIN')).toBe(false);
    expect(canReportProblem({ status: 'CONFIRMED', actions: [] }, null)).toBe(false);
  });
});

describe('own complaints (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const mine = async (status?: string) =>
    (
      await apiRequest(
        { url: '/complaints', params: { status } },
        paginatedResponse(complaintSchema),
        client,
      )
    ).data;
  const create = async (data: unknown) =>
    (
      await apiRequest(
        { url: '/complaints', method: 'POST', data },
        dataResponse(complaintSchema),
        client,
      )
    ).data;
  const bookings = async () =>
    (
      await apiRequest(
        { url: '/bookings', params: { limit: 50 } },
        paginatedResponse(bookingSummarySchema),
        client,
      )
    ).data;
  const description = 'মিস্ত্রী বলার পরেও আর আসেননি।';

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000101'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('lists only what the caller raised, disputes included, without phone numbers', async () => {
    expect(await mine()).toHaveLength(2);
    const done = (await bookings()).find((b) => b.status === 'COMPLETED')!;
    await client.post(`/bookings/${done.id}/dispute`, { reason: description });
    const all = await mine();
    expect(all).toHaveLength(3);
    expect(all[0]).toMatchObject({ booking: { id: done.id }, description, status: 'OPEN' });
    expect(new Set(all.map((c) => c.raisedBy.role))).toEqual(new Set(['CUSTOMER']));
    expect(JSON.stringify(all)).not.toContain('+880');
    expect((await mine('RESOLVED')).every((c) => c.resolution)).toBe(true);
  });

  it('files one about a booking, once, and the admin sees it', async () => {
    const booking = (await bookings()).find((b) => b.status === 'ACCEPTED')!;
    const body = { bookingId: booking.id, description };
    expect(await create(body)).toMatchObject({
      status: 'OPEN',
      booking: { bookingNo: booking.bookingNo },
      against: { role: 'WORKER' },
    });
    await expect(create(body)).rejects.toMatchObject({ code: 'COMPLAINT_ALREADY_OPEN' });

    await signIn('01300000100');
    const { data } = await apiRequest(
      { url: '/admin/complaints', params: { bookingId: booking.id } },
      paginatedResponse(adminComplaintSchema),
      client,
    );
    expect(data).toHaveLength(1);
  });

  it('takes a general one from a worker, against nobody', async () => {
    await signIn('01300000102');
    expect(await create({ description })).toMatchObject({ booking: null, against: null });
  });

  it('refuses someone else’s booking and the admin', async () => {
    const [booking] = await bookings();
    await signIn('01300000105');
    const body = { bookingId: booking!.id, description };
    await expect(create(body)).rejects.toMatchObject({ code: 'BOOKING_NOT_FOUND' });
    await signIn('01300000100');
    await expect(create({ description })).rejects.toMatchObject({ status: 403 });
  });
});
