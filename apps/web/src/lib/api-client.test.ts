import { dataResponse, meResponseSchema } from '@mistri/shared';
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
});

describe('mock API', () => {
  it('registers a new customer and refuses the same phone twice', async () => {
    const client = createApiClient({ baseURL: BASE });
    const body = { phone: '01300000199', name: 'নতুন গ্রাহক', password: 'secret-1' };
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
  });
});
