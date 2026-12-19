import {
  adminCommissionSchema,
  assignCandidateSchema,
  bookingActionPath,
  bookingSchema,
  bookingSummarySchema,
  dataResponse,
  paginatedResponse,
  type BookingAction,
  type BookingStatus,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { dhakaDayTime } from '@/features/bookings/schedule';
import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { actionText, adminFormActions, dayRange, toActionBody } from './actions';
import {
  draftOfBooking,
  emptyBookingDraft,
  toAdminCreateBody,
  toAdminUpdateBody,
  type BookingDraft,
} from './draft';

describe('admin booking helpers', () => {
  it('offers the form actions the api allows, forward steps first', () => {
    expect(adminFormActions(['ASSIGN', 'CANCEL'])).toEqual(['CANCEL']);
    expect(adminFormActions(['CANCEL', 'RESOLVE'])).toEqual(['RESOLVE', 'CANCEL']);
    expect(adminFormActions(['ACCEPT', 'UNASSIGN', 'CANCEL'])[0]).toBe('ACCEPT');
    expect(adminFormActions([])).toEqual([]);
  });

  it('builds the body of each action', () => {
    expect(toActionBody('CONFIRM', { text: '', method: 'CASH' })).toEqual({
      body: { paymentMethod: 'CASH' },
    });
    expect(toActionBody('RESOLVE', { text: ' ঠিক আছে ', method: 'BKASH' })).toEqual({
      body: { note: 'ঠিক আছে', paymentMethod: 'BKASH' },
    });
    expect(toActionBody('UNASSIGN', { text: ' অসুস্থ ', method: null })).toEqual({
      body: { reason: 'অসুস্থ' },
    });
  });

  it('builds the steps taken for the worker, with the bill in Bangla digits', () => {
    const empty = { text: '', method: null };
    expect(toActionBody('ACCEPT', empty)).toEqual({ body: {} });
    expect(toActionBody('COMPLETE', { ...empty, amount: '১২০০' })).toEqual({
      body: { finalAmount: 120_000 },
    });
    expect(toActionBody('COMPLETE', empty)).toEqual({ errors: { amount: 'মোট বিল লিখুন' } });
  });

  it('says everything that is missing at once', () => {
    expect(toActionBody('RESOLVE', { text: '  ', method: null })).toEqual({
      errors: { text: 'নিষ্পত্তির বিবরণ লিখুন', method: 'গ্রাহক কীভাবে টাকা দিয়েছেন, বাছুন' },
    });
    expect(toActionBody('CANCEL', { text: '', method: null })).toEqual({
      errors: { text: 'কারণ লিখুন' },
    });
  });

  it('explains a cancel differently once the customer has complained', () => {
    expect(actionText('CANCEL', 'DISPUTED').button).not.toBe(
      actionText('CANCEL', 'PENDING').button,
    );
  });

  it('asks for everything a phone booking needs', () => {
    const result = toAdminCreateBody(emptyBookingDraft, 'c1', new Date());
    expect('errors' in result && Object.keys(result.errors).sort()).toEqual([
      'address',
      'areaId',
      'day',
      'description',
      'skillId',
    ]);
  });

  it('turns a Dhaka day into UTC times', () => {
    expect(dayRange('')).toEqual({});
    expect(dayRange('2026-12-12')).toEqual({
      from: '2026-12-11T18:00:00.000Z',
      to: '2026-12-12T18:00:00.000Z',
    });
  });
});

describe('admin bookings (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const list = async (params: Record<string, unknown> = {}) =>
    (
      await apiRequest(
        { url: '/admin/bookings', params },
        paginatedResponse(bookingSummarySchema),
        client,
      )
    ).data;
  const first = async (status: BookingStatus) => (await list({ status }))[0]!;
  const get = async (id: string) =>
    (await apiRequest({ url: `/bookings/${id}` }, dataResponse(bookingSchema), client)).data;
  const act = async (id: string, action: BookingAction, data: unknown) =>
    (
      await apiRequest(
        { url: bookingActionPath(action, id), method: 'POST', data },
        dataResponse(bookingSchema),
        client,
      )
    ).data;
  const candidates = async (id: string, includeOtherAreas = false) =>
    (
      await apiRequest(
        { url: `/admin/bookings/${id}/candidates`, params: { includeOtherAreas } },
        dataResponse(z.array(assignCandidateSchema)),
        client,
      )
    ).data;
  const commissionsOf = async (bookingNo: string) =>
    (
      await apiRequest(
        { url: '/admin/commissions', params: { limit: 50 } },
        paginatedResponse(adminCommissionSchema),
        client,
      )
    ).data.filter((c) => c.bookingNo === bookingNo);

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('filters by status and day, and finds by number or customer phone', async () => {
    const waiting = await list({ status: 'PENDING' });
    expect(waiting.map((b) => b.bookingNo)).toEqual(['B26-000107', 'B26-000101']);
    expect((await list({ q: 'b26-000101' })).map((b) => b.bookingNo)).toEqual(['B26-000101']);
    expect(await list({ q: '01300000103' })).toHaveLength(3);

    const booking = waiting[0]!;
    const day = new Date(Date.parse(booking.scheduledAt) + 6 * 3_600_000)
      .toISOString()
      .slice(0, 10);
    const thatDay = await list(dayRange(day));
    expect(thatDay.map((b) => b.bookingNo)).toContain(booking.bookingNo);
    expect(thatDay.map((b) => b.bookingNo)).not.toContain('B26-000101');
  });

  it('shows the admin both phone numbers', async () => {
    const booking = await get((await first('ASSIGNED')).id);
    expect(booking.customer.phone).not.toBeNull();
    expect(booking.worker?.phone).not.toBeNull();
  });

  it('lists the requested worker first and says who is busy', async () => {
    const booking = await first('PENDING');
    const found = await candidates(booking.id);
    expect(found[0]).toMatchObject({ phone: '+8801300000105', isRequested: true });
    const busy = found.find((c) => c.phone === '+8801300000102');
    expect(busy?.clashingBookingNos).toEqual(['B26-000105']);

    const everywhere = await candidates(booking.id, true);
    expect(everywhere.length).toBeGreaterThanOrEqual(found.length);
    expect(everywhere.every((c) => c.skills.some((s) => s.id === booking.skill.id))).toBe(true);
  });

  it('assigns a free worker, who then sees the job, and takes it back', async () => {
    const { id } = await first('PENDING');
    const worker = (await candidates(id))[0]!;
    const assigned = await act(id, 'ASSIGN', { workerId: worker.id, note: 'মই নিয়ে যাবেন' });
    expect(assigned).toMatchObject({ status: 'ASSIGNED', worker: { id: worker.id } });
    expect(assigned.timeline.at(-1)?.note).toBe('মই নিয়ে যাবেন');

    await signIn('01300000105');
    expect((await get(id)).status).toBe('ASSIGNED');
    await signIn('01300000100');

    const back = await act(id, 'UNASSIGN', { reason: 'মিস্ত্রী অসুস্থ' });
    expect(back).toMatchObject({ status: 'PENDING', worker: null });
    expect(back.actions).toContain('ASSIGN');
  });

  it('refuses a busy worker, one without the skill, and a booking already assigned', async () => {
    const { id } = await first('PENDING');
    const busy = (await candidates(id)).find((c) => c.clashingBookingNos.length > 0)!;
    await expect(act(id, 'ASSIGN', { workerId: busy.id })).rejects.toMatchObject({
      code: 'WORKER_SCHEDULE_CLASH',
    });
    const plumbing = (await list({ q: 'B26-000101' }))[0]!;
    await expect(act(plumbing.id, 'ASSIGN', { workerId: busy.id })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    const assigned = await first('ASSIGNED');
    await expect(act(assigned.id, 'ASSIGN', { workerId: busy.id })).rejects.toMatchObject({
      code: 'BOOKING_STATUS_CONFLICT',
    });
  });

  const send = async (method: 'POST' | 'PATCH', url: string, data: unknown) =>
    (await apiRequest({ url, method, data }, dataResponse(bookingSchema), client)).data;

  it('books for a customer, corrects the booking and does the steps for the worker', async () => {
    const someone = await get((await first('PENDING')).id);
    const draft: BookingDraft = {
      ...draftOfBooking(someone),
      address: 'নতুন বাড়ি, পরীক্ষার রাস্তা',
      ...dhakaDayTime(new Date(Date.now() + 3 * 24 * 3_600_000).toISOString()),
    };
    const made = toAdminCreateBody(draft, someone.customer.id, new Date());
    if ('errors' in made) throw new Error(JSON.stringify(made.errors));
    const booking = await send('POST', '/admin/bookings', made.body);
    expect(booking).toMatchObject({ status: 'PENDING', customer: { id: someone.customer.id } });

    expect(toAdminUpdateBody(draftOfBooking(booking), booking, new Date())).toEqual({ body: {} });
    const edit = toAdminUpdateBody(
      { ...draftOfBooking(booking), address: 'ঠিক করা ঠিকানা' },
      booking,
      new Date(),
    );
    expect(edit).toEqual({ body: { address: 'ঠিক করা ঠিকানা' } });
    const path = `/admin/bookings/${booking.id}`;
    const edited = await send('PATCH', path, { address: 'ঠিক করা ঠিকানা' });
    expect(edited.timeline.at(-1)).toMatchObject({ fromStatus: 'PENDING', toStatus: 'PENDING' });
    await expect(send('PATCH', path, { finalAmount: 5_000 })).rejects.toMatchObject({
      code: 'BOOKING_STATUS_CONFLICT',
    });

    const worker = (await candidates(booking.id, true)).find(
      (c) => c.clashingBookingNos.length === 0,
    )!;
    await act(booking.id, 'ASSIGN', { workerId: worker.id });
    await send('POST', `${path}/accept`, {});
    await send('POST', `${path}/start`, {});
    const done = await send('POST', `${path}/complete`, { finalAmount: 90_000 });
    expect(done).toMatchObject({ status: 'COMPLETED', finalAmount: 90_000, media: [] });
  });

  it('settles a dispute for the worker, which makes a commission', async () => {
    const disputed = await first('DISPUTED');
    expect(await commissionsOf(disputed.bookingNo)).toHaveLength(0);
    const settled = await act(disputed.id, 'RESOLVE', {
      note: 'মিস্ত্রী লাইট ঠিক করে দিয়েছেন',
      paymentMethod: 'CASH',
    });
    expect(settled.status).toBe('CONFIRMED');
    expect(await commissionsOf(disputed.bookingNo)).toHaveLength(1);
  });

  it('settles a dispute for the customer without a commission', async () => {
    const disputed = await first('DISPUTED');
    const cancelled = await act(disputed.id, 'CANCEL', { reason: 'কাজ ঠিক হয়নি' });
    expect(cancelled).toMatchObject({ status: 'CANCELLED', cancelledReason: 'কাজ ঠিক হয়নি' });
    expect(await commissionsOf(disputed.bookingNo)).toHaveLength(0);
  });

  it('is closed to everyone else', async () => {
    await signIn('01300000101');
    await expect(list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
