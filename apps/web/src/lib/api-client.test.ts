import {
  bookingSchema,
  bookingSummarySchema,
  dataResponse,
  myWorkerProfileSchema,
  portfolioItemSchema,
  signUploadResponseSchema,
  meResponseSchema,
  paginatedResponse,
  workerCardSchema,
  workerProfileSchema,
  workerReviewsResponseSchema,
} from '@/contracts';
import { HttpResponse, http } from 'msw/http';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createHandlers, MOCK_PASSWORD, resetMockDb } from '../mocks/handlers';

import { createApiClient, apiRequest } from './api-client';
import { ApiError } from './api-error';

const BASE = 'http://localhost/api/v1';
const server = setupServer(...createHandlers(BASE));

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  resetMockDb();
});
afterAll(() => server.close());

const meSchema = dataResponse(meResponseSchema);

async function signIn(client = createApiClient({ baseURL: BASE })) {
  await client.post('/auth/login', { phone: '01300000101', password: MOCK_PASSWORD });
  return client;
}

describe('apiRequest', () => {
  it('returns data that matches the shared schema', async () => {
    const client = await signIn();
    const me = await apiRequest({ url: '/me' }, meSchema, client);
    expect(me.data.role).toBe('CUSTOMER');
    expect(me.data.phone).toBe('+8801300000101');
  });

  it('turns an API error into ApiError with the Bangla message', async () => {
    const client = createApiClient({ baseURL: BASE });
    const error = await client
      .post('/auth/login', { phone: '01300000101', password: 'wrong' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect((error as ApiError).message).toBe('ফোন নম্বর বা পাসওয়ার্ড ভুল');
  });

  it('keeps field errors for forms', async () => {
    const client = createApiClient({ baseURL: BASE });
    const error = (await client
      .post('/auth/register', { phone: '123', name: 'ক', password: '1' })
      .catch((e: unknown) => e)) as ApiError;
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(error.fieldErrors())).toEqual(
      expect.arrayContaining(['phone', 'name', 'password']),
    );
  });

  it('reports a response that breaks the contract as INVALID_RESPONSE', async () => {
    server.use(http.get(`${BASE}/me`, () => HttpResponse.json({ data: { id: 'not-a-uuid' } })));
    const client = createApiClient({ baseURL: BASE });
    await expect(apiRequest({ url: '/me' }, meSchema, client)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('reports a dropped connection as NETWORK_ERROR', async () => {
    server.use(http.get(`${BASE}/me`, () => HttpResponse.error()));
    const client = createApiClient({ baseURL: BASE });
    await expect(apiRequest({ url: '/me' }, meSchema, client)).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });
});

describe('401 handling', () => {
  it('refreshes once and retries the request', async () => {
    const client = await signIn();
    let meCalls = 0;
    server.use(
      http.get(`${BASE}/me`, () => {
        meCalls += 1;
        // First call: access token "expired". After the refresh it goes through to the mock.
        if (meCalls === 1) {
          return HttpResponse.json(
            { error: { code: 'UNAUTHENTICATED', message: 'আবার লগইন করুন' } },
            { status: 401 },
          );
        }
        return undefined;
      }),
    );
    const me = await apiRequest({ url: '/me' }, meSchema, client);
    expect(me.data.role).toBe('CUSTOMER');
    expect(meCalls).toBe(2);
  });

  it('shares one refresh between requests that fail together', async () => {
    const client = await signIn();
    let refreshCalls = 0;
    let failMe = true;
    server.use(
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        failMe = false;
        return undefined;
      }),
      http.get(`${BASE}/me`, () =>
        failMe
          ? HttpResponse.json(
              { error: { code: 'UNAUTHENTICATED', message: 'আবার লগইন করুন' } },
              { status: 401 },
            )
          : undefined,
      ),
    );
    await Promise.all([
      apiRequest({ url: '/me' }, meSchema, client),
      apiRequest({ url: '/me' }, meSchema, client),
      apiRequest({ url: '/me' }, meSchema, client),
    ]);
    expect(refreshCalls).toBe(1);
  });

  it('calls onSessionExpired when the refresh fails too', async () => {
    const onSessionExpired = vi.fn();
    const client = createApiClient({ baseURL: BASE, onSessionExpired });
    await expect(apiRequest({ url: '/me' }, meSchema, client)).rejects.toMatchObject({
      status: 401,
    });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('does not try to refresh after a failed login', async () => {
    const onSessionExpired = vi.fn();
    const client = createApiClient({ baseURL: BASE, onSessionExpired });
    await expect(
      client.post('/auth/login', { phone: '01300000101', password: 'wrong' }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('does not refresh when the current password is wrong', async () => {
    const client = await signIn();
    let refreshCalls = 0;
    server.use(
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return undefined;
      }),
    );
    await expect(
      client.post('/me/password', { currentPassword: 'wrong', newPassword: 'new-secret' }),
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(refreshCalls).toBe(0);
  });
});

describe('mock API', () => {
  it('answers like the BFF: the user and a role cookie, never a token', async () => {
    const client = createApiClient({ baseURL: BASE });
    const response = await client.post('/auth/login', {
      phone: '01300000102',
      password: MOCK_PASSWORD,
    });
    expect(JSON.stringify(response.data)).not.toMatch(/token"/i);
    expect(response.data.data.user.role).toBe('WORKER');
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringContaining('mistri_session=WORKER')]),
    );
  });

  it('drops the role cookie when the refresh is refused, like the BFF', async () => {
    const response = await fetch(`${BASE}/auth/refresh`, { method: 'POST' });
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toContain('mistri_session=; Path=/; Max-Age=0');
  });

  it('changes the password and clears mustChangePassword', async () => {
    const client = createApiClient({ baseURL: BASE });
    await client.post('/auth/login', { phone: '01300000103', password: MOCK_PASSWORD });
    const changed = await client.post('/me/password', {
      currentPassword: MOCK_PASSWORD,
      newPassword: 'new-secret',
    });
    expect(changed.data.data.user.mustChangePassword).toBe(false);
  });

  it('registers a new customer and refuses the same phone twice', async () => {
    const client = createApiClient({ baseURL: BASE });
    const body = { phone: '01300000199', name: 'নতুন গ্রাহক', password: 'secret-1', otp: '123456' };
    await expect(client.post('/auth/register', { ...body, otp: '000000' })).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_OTP',
    });
    const created = await apiRequest(
      { url: '/auth/register', method: 'POST', data: body },
      z.object({ data: z.object({ user: z.object({ role: z.string() }) }) }),
      client,
    );
    expect(created.data.user.role).toBe('CUSTOMER');
    await expect(client.post('/auth/register', body)).rejects.toMatchObject({
      status: 409,
      code: 'PHONE_ALREADY_REGISTERED',
    });
    await expect(
      client.post('/auth/otp', { phone: body.phone, purpose: 'REGISTER' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('resets a forgotten password with the OTP and signs in with it', async () => {
    const client = createApiClient({ baseURL: BASE });
    const phone = '01300000198';
    await client.post('/auth/register', {
      phone,
      name: 'ভুলো',
      password: 'old-pass-1',
      otp: '123456',
    });
    expect((await client.post('/auth/otp', { phone, purpose: 'RESET_PASSWORD' })).status).toBe(200);
    await expect(
      client.post('/auth/otp', { phone: '01300000197', purpose: 'RESET_PASSWORD' }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      client.post('/auth/password/reset', { phone, otp: '000000', newPassword: 'new-pass-1' }),
    ).rejects.toMatchObject({ code: 'INVALID_OTP' });
    const reset = await client.post('/auth/password/reset', {
      phone,
      otp: '123456',
      newPassword: 'new-pass-1',
    });
    expect(reset.status).toBe(200);
    expect((await client.post('/auth/login', { phone, password: 'new-pass-1' })).status).toBe(200);
  });
});

describe('mock worker search', () => {
  const list = paginatedResponse(workerCardSchema);
  const client = createApiClient({ baseURL: BASE });

  it('pages through the workers with a cursor', async () => {
    const first = await apiRequest({ url: '/workers', params: { limit: 5 } }, list, client);
    expect(first.data).toHaveLength(5);
    expect(first.meta.nextCursor).toBeTruthy();
    const second = await apiRequest(
      { url: '/workers', params: { limit: 5, cursor: first.meta.nextCursor } },
      list,
      client,
    );
    expect(second.data[0]?.id).not.toBe(first.data[0]?.id);
  });

  it('filters by skill and online, sorted by rating', async () => {
    const page = await apiRequest(
      { url: '/workers', params: { skill: 1, online: 'true' } },
      list,
      client,
    );
    expect(page.data.length).toBeGreaterThan(0);
    for (const worker of page.data) {
      expect(worker.skills.some((skill) => skill.id === 1)).toBe(true);
      expect(worker.availability).toBe('ONLINE');
    }
    const ratings = page.data.map((worker) => worker.avgRating);
    expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
  });

  it('returns a profile and its reviews, and 404 for an unknown worker', async () => {
    const { data } = await apiRequest({ url: '/workers', params: { limit: 1 } }, list, client);
    const id = data[0]!.id;
    await apiRequest({ url: `/workers/${id}` }, dataResponse(workerProfileSchema), client);
    await apiRequest({ url: `/workers/${id}/reviews` }, workerReviewsResponseSchema, client);
    await expect(
      apiRequest(
        { url: '/workers/0193b3c4-0000-7000-8000-000000009999' },
        dataResponse(workerProfileSchema),
        client,
      ),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('mock worker application', () => {
  const sign = (client: Awaited<ReturnType<typeof signIn>>, purpose: 'NID' | 'AVATAR') =>
    apiRequest(
      {
        url: '/uploads/sign',
        method: 'POST',
        data: { purpose, contentType: 'image/jpeg', sizeBytes: 200_000 },
      },
      dataResponse(signUploadResponseSchema),
      client,
    );

  it('signs uploads, takes the application and makes the customer a worker', async () => {
    const client = await signIn();
    const front = (await sign(client, 'NID')).data.key;
    const back = (await sign(client, 'NID')).data.key;
    const body = {
      nidNumber: '1990123456',
      nidFrontKey: front,
      nidBackKey: back,
      skillIds: [1],
      areaIds: [5],
      experienceYears: 7,
    };
    await expect(
      client.post('/workers/apply', { ...body, nidNumber: '1234567890' }),
    ).rejects.toMatchObject({ status: 409, code: 'NID_ALREADY_REGISTERED' });

    const created = await apiRequest(
      { url: '/workers/apply', method: 'POST', data: body },
      dataResponse(myWorkerProfileSchema),
      client,
    );
    expect(created.data.status).toBe('PENDING_VERIFICATION');
    const me = await apiRequest({ url: '/me' }, meSchema, client);
    expect(me.data.role).toBe('WORKER');
    await expect(client.post('/workers/apply', body)).rejects.toMatchObject({
      status: 409,
      code: 'WORKER_ALREADY_APPLIED',
    });
  });

  it('refuses an upload key that belongs to someone else', async () => {
    const client = await signIn();
    const key = 'nid/0193b3c4-0000-7000-8000-000000000999/0193b3c4-0000-7000-8000-000000000001';
    await expect(
      client.post('/workers/apply', {
        nidNumber: '1990123456',
        nidFrontKey: key,
        nidBackKey: (await sign(client, 'NID')).data.key,
        skillIds: [1],
        areaIds: [5],
        experienceYears: 7,
      }),
    ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });
});

describe('mock worker profile and portfolio', () => {
  const signInWorker = async () => {
    const client = createApiClient({ baseURL: BASE });
    await client.post('/auth/login', { phone: '01300000102', password: MOCK_PASSWORD });
    return client;
  };
  const profileSchema = dataResponse(myWorkerProfileSchema);

  it('updates the profile and clears a field sent as empty', async () => {
    const client = await signInWorker();
    const updated = await apiRequest(
      { url: '/workers/me', method: 'PATCH', data: { skillIds: [2, 6], bio: '', dailyRate: null } },
      profileSchema,
      client,
    );
    expect(updated.data.skills.map((s) => s.id)).toEqual([2, 6]);
    expect(updated.data.bio).toBeNull();
    expect(updated.data.dailyRate).toBeNull();
  });

  it('adds and deletes portfolio items, and stops at the limit', async () => {
    const client = await signInWorker();
    const mediaKey = async () =>
      (
        await apiRequest(
          {
            url: '/uploads/sign',
            method: 'POST',
            data: { purpose: 'PORTFOLIO', contentType: 'image/jpeg', sizeBytes: 1000 },
          },
          dataResponse(signUploadResponseSchema),
          client,
        )
      ).data.key;
    const add = async () =>
      apiRequest(
        {
          url: '/workers/me/portfolio',
          method: 'POST',
          data: { mediaKey: await mediaKey(), mediaType: 'IMAGE', caption: 'ওয়্যারিং' },
        },
        dataResponse(portfolioItemSchema),
        client,
      );
    const first = await add();
    await client.delete(`/workers/me/portfolio/${first.data.id}`);
    expect(
      (await apiRequest({ url: '/workers/me' }, profileSchema, client)).data.portfolio,
    ).toHaveLength(0);

    for (let i = 0; i < 20; i += 1) await add();
    await expect(add()).rejects.toMatchObject({ status: 409, code: 'PORTFOLIO_LIMIT_REACHED' });
  });
});

describe('mock bookings', () => {
  const login = async (phone: string) => {
    const client = createApiClient({ baseURL: BASE });
    await client.post('/auth/login', { phone, password: MOCK_PASSWORD });
    return client;
  };
  const bookingResponse = dataResponse(bookingSchema);
  const list = (client: Awaited<ReturnType<typeof login>>, scope: 'active' | 'past') =>
    apiRequest(
      { url: '/bookings', params: { scope } },
      paginatedResponse(bookingSummarySchema),
      client,
    );
  const act = (
    client: Awaited<ReturnType<typeof login>>,
    id: string,
    action: string,
    data: unknown = {},
  ) =>
    apiRequest({ url: `/bookings/${id}/${action}`, method: 'POST', data }, bookingResponse, client);
  const key = async (client: Awaited<ReturnType<typeof login>>, purpose: string) =>
    (
      await apiRequest(
        {
          url: '/uploads/sign',
          method: 'POST',
          data: { purpose, contentType: 'image/jpeg', sizeBytes: 1000 },
        },
        dataResponse(signUploadResponseSchema),
        client,
      )
    ).data.key;

  it('lists the customer bookings by scope and hides the phone until accepted', async () => {
    const client = await login('01300000101');
    const active = (await list(client, 'active')).data;
    expect(active.map((b) => b.status)).not.toContain('CONFIRMED');
    expect((await list(client, 'past')).data.map((b) => b.status).sort()).toEqual([
      'CANCELLED',
      'CONFIRMED',
    ]);
    const assigned = active.find((b) => b.status === 'ASSIGNED');
    expect(assigned?.worker?.phone).toBeNull();
    const accepted = active.find((b) => b.status === 'ACCEPTED');
    expect(accepted?.worker?.phone).toBe('+8801300000102');
  });

  it('creates a booking, then refuses a time too soon', async () => {
    const client = await login('01300000101');
    const body = {
      skillId: 2,
      areaId: 2,
      address: 'বাসা ৫, কলেজ রোড',
      description: 'বাথরুমের কল দিয়ে পানি পড়ে।',
      scheduledAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
      mediaKeys: [await key(client, 'BOOKING_REQUEST')],
    };
    const created = await apiRequest(
      { url: '/bookings', method: 'POST', data: body },
      bookingResponse,
      client,
    );
    expect(created.data).toMatchObject({ status: 'PENDING', actions: ['CANCEL'] });
    expect(created.data.media).toHaveLength(1);
    await expect(
      client.post('/bookings', { ...body, scheduledAt: new Date().toISOString() }),
    ).rejects.toMatchObject({ status: 400, details: [{ path: 'scheduledAt' }] });
  });

  it('walks a job from accept to confirm, and refuses a wrong step', async () => {
    const worker = await login('01300000102');
    const job = (await list(worker, 'active')).data.find(
      (b) => b.status === 'ASSIGNED' && b.bookingNo === 'B26-000106',
    );
    if (!job) throw new Error('no assigned job');
    await expect(
      act(worker, job.id, 'complete', { finalAmount: 100, mediaKeys: [] }),
    ).rejects.toMatchObject({ status: 409, code: 'BOOKING_STATUS_CONFLICT' });
    expect((await act(worker, job.id, 'accept')).data.customer.phone).toBe('+8801300000101');
    await act(worker, job.id, 'start', { mediaKeys: [await key(worker, 'BOOKING_BEFORE')] });
    const done = await act(worker, job.id, 'complete', {
      finalAmount: 150_000,
      mediaKeys: [await key(worker, 'BOOKING_AFTER')],
    });
    expect(done.data).toMatchObject({ status: 'COMPLETED', finalAmount: 150_000 });

    const customer = await login('01300000101');
    const confirmed = await act(customer, job.id, 'confirm', { paymentMethod: 'BKASH' });
    expect(confirmed.data.status).toBe('CONFIRMED');
    expect(confirmed.data.timeline.at(-1)?.note).toBe('পেমেন্ট: বিকাশ');
  });

  it('lets a worker reject with a reason, after which the job is gone', async () => {
    const worker = await login('01300000102');
    const job = (await list(worker, 'active')).data.find((b) => b.bookingNo === 'B26-000106');
    if (!job) throw new Error('no assigned job');
    await expect(act(worker, job.id, 'reject', { reason: '' })).rejects.toMatchObject({
      status: 400,
    });
    const answer = await worker.post(`/bookings/${job.id}/reject`, { reason: 'অন্য কাজ আছে' });
    expect(answer.status).toBe(204);
    await expect(getBooking(worker, job.id)).rejects.toMatchObject({
      status: 404,
      code: 'BOOKING_NOT_FOUND',
    });
  });

  const getBooking = (client: Awaited<ReturnType<typeof login>>, id: string) =>
    apiRequest({ url: `/bookings/${id}` }, bookingResponse, client);
});
