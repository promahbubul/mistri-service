import type { AuthUser } from '@/contracts';
import { HttpResponse, http } from 'msw/http';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { handleBffRequest } from './bff';

const API = 'http://api.test';
const SITE = 'http://localhost:3000';
const config = { apiUrl: API, secureCookies: true };

const user: AuthUser = {
  id: '0193b3c4-0000-7000-8000-000000000101',
  phone: '+8801300000101',
  name: 'নকল গ্রাহক',
  role: 'CUSTOMER',
  status: 'ACTIVE',
  avatarUrl: null,
  mustChangePassword: false,
  createdAt: '2026-12-01T04:00:00.000Z',
};

/** What the API answers for login/register/refresh/password change. */
const tokensBody = () => ({
  data: {
    accessToken: 'secret-access',
    accessTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    user,
  },
});

/** Last request the fake API received. */
let received: Request | null = null;
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  received = null;
});
afterAll(() => server.close());

function browserRequest(
  path: string,
  init: { method?: string; body?: string; headers?: Record<string, string> } = {},
) {
  const method = init.method ?? 'POST';
  return new Request(`${SITE}/api/v1/${path}`, {
    method,
    body: init.body,
    headers: {
      host: 'localhost:3000',
      ...(method === 'GET' ? {} : { origin: SITE, 'content-type': 'application/json' }),
      ...init.headers,
    },
  });
}

describe('session responses', () => {
  it('keeps the tokens in httpOnly cookies and out of the JSON', async () => {
    server.use(
      http.post(`${API}/api/v1/auth/login`, ({ request }) => {
        received = request;
        return HttpResponse.json(tokensBody(), {
          headers: { 'set-cookie': 'mistri_rt=secret-refresh; Path=/api/v1/auth; HttpOnly' },
        });
      }),
    );
    const response = await handleBffRequest(
      browserRequest('auth/login', { body: JSON.stringify({ phone: 'x', password: 'y' }) }),
      'auth/login',
      config,
    );

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain('secret-access');
    expect(JSON.parse(text).data.user.role).toBe('CUSTOMER');

    const cookies = response.headers.getSetCookie();
    expect(cookies).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /^mistri_at=secret-access; Path=\/api\/v1; Max-Age=\d+; HttpOnly; SameSite=Lax; Secure$/,
        ),
        expect.stringMatching(/^mistri_session=CUSTOMER; Path=\/; .*HttpOnly/),
        'mistri_rt=secret-refresh; Path=/api/v1/auth; HttpOnly',
      ]),
    );
    expect(await received?.json()).toEqual({ phone: 'x', password: 'y' });
  });

  it('signs in after a password reset with the OTP', async () => {
    server.use(
      http.post(`${API}/api/v1/auth/password/reset`, () => HttpResponse.json(tokensBody())),
    );
    const response = await handleBffRequest(
      browserRequest('auth/password/reset', {
        body: JSON.stringify({ phone: 'x', otp: '123456', newPassword: 'new-pass-1' }),
      }),
      'auth/password/reset',
      config,
    );
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain('secret-access');
    expect(response.headers.getSetCookie()).toEqual(
      expect.arrayContaining([expect.stringMatching(/^mistri_at=secret-access;/)]),
    );
  });

  it('refuses an API answer that does not match the contract', async () => {
    server.use(http.post(`${API}/api/v1/auth/login`, () => HttpResponse.json({ data: {} })));
    const response = await handleBffRequest(
      browserRequest('auth/login', { body: '{}' }),
      'auth/login',
      config,
    );
    expect(response.status).toBe(502);
  });
});

describe('forwarding', () => {
  it('sends the access cookie as a Bearer token and drops other cookies', async () => {
    server.use(
      http.get(`${API}/api/v1/me`, ({ request }) => {
        received = request;
        return HttpResponse.json({ data: user });
      }),
    );
    const response = await handleBffRequest(
      browserRequest('me', {
        method: 'GET',
        headers: { cookie: 'mistri_at=abc; mistri_rt=refresh; other=1' },
      }),
      'me',
      config,
    );
    expect(response.status).toBe(200);
    expect(received?.headers.get('authorization')).toBe('Bearer abc');
    expect(received?.headers.get('cookie')).toBeNull();
  });

  it('passes the refresh cookie to auth routes only', async () => {
    server.use(
      http.post(`${API}/api/v1/auth/refresh`, ({ request }) => {
        received = request;
        return HttpResponse.json(tokensBody());
      }),
    );
    await handleBffRequest(
      browserRequest('auth/refresh', { body: '{}', headers: { cookie: 'mistri_rt=refresh' } }),
      'auth/refresh',
      config,
    );
    expect(received?.headers.get('cookie')).toBe('mistri_rt=refresh');
  });

  it('forwards the device id and the client address for the sign-up guard', async () => {
    server.use(
      http.post(`${API}/api/v1/auth/otp`, ({ request }) => {
        received = request;
        return HttpResponse.json({ data: { sent: false } });
      }),
    );
    await handleBffRequest(
      browserRequest('auth/otp', {
        body: '{}',
        headers: { 'x-device-id': 'web-test-device', 'x-forwarded-for': '203.0.113.5' },
      }),
      'auth/otp',
      config,
    );
    expect(received?.headers.get('x-device-id')).toBe('web-test-device');
    expect(received?.headers.get('x-forwarded-for')).toBe('203.0.113.5');
  });

  it('keeps the query string', async () => {
    server.use(
      http.get(`${API}/api/v1/bookings`, ({ request }) => {
        received = request;
        return HttpResponse.json({ data: [] });
      }),
    );
    const request = new Request(`${SITE}/api/v1/bookings?limit=20`, {
      headers: { host: 'localhost:3000' },
    });
    await handleBffRequest(request, 'bookings', config);
    expect(new URL(received?.url ?? '').search).toBe('?limit=20');
  });

  it('refuses a path that climbs out of /api/v1', async () => {
    const response = await handleBffRequest(
      browserRequest('..', { method: 'GET' }),
      '../admin',
      config,
    );
    expect(response.status).toBe(404);
  });

  it('answers 502 when the API cannot be reached', async () => {
    server.use(http.get(`${API}/api/v1/me`, () => HttpResponse.error()));
    const response = await handleBffRequest(browserRequest('me', { method: 'GET' }), 'me', config);
    expect(response.status).toBe(502);
  });
});

describe('CSRF', () => {
  it('refuses a write from another site', async () => {
    const response = await handleBffRequest(
      browserRequest('auth/logout', { body: '{}', headers: { origin: 'https://evil.example' } }),
      'auth/logout',
      config,
    );
    expect(response.status).toBe(403);
  });

  it('refuses a write with no Origin header', async () => {
    const request = new Request(`${SITE}/api/v1/auth/logout`, {
      method: 'POST',
      body: '{}',
      headers: { host: 'localhost:3000', 'content-type': 'application/json' },
    });
    expect((await handleBffRequest(request, 'auth/logout', config)).status).toBe(403);
  });

  it('refuses a body that is not JSON (an HTML form post)', async () => {
    const response = await handleBffRequest(
      browserRequest('auth/login', {
        body: 'phone=x&password=y',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
      }),
      'auth/login',
      config,
    );
    expect(response.status).toBe(415);
  });
});

describe('ending the session', () => {
  const clearsCookies = (response: Response) =>
    expect(response.headers.getSetCookie()).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^mistri_at=; Path=\/api\/v1; Max-Age=0/),
        expect.stringMatching(/^mistri_session=; Path=\/; Max-Age=0/),
      ]),
    );

  it('clears the cookies after logout', async () => {
    server.use(
      http.post(`${API}/api/v1/auth/logout`, () => new HttpResponse(null, { status: 204 })),
    );
    const response = await handleBffRequest(
      browserRequest('auth/logout', { body: '{}' }),
      'auth/logout',
      config,
    );
    expect(response.status).toBe(204);
    clearsCookies(response);
  });

  it('clears the cookies when the refresh is refused', async () => {
    server.use(
      http.post(`${API}/api/v1/auth/refresh`, () =>
        HttpResponse.json({ error: { code: 'UNAUTHENTICATED', message: 'x' } }, { status: 401 }),
      ),
    );
    const response = await handleBffRequest(
      browserRequest('auth/refresh', { body: '{}' }),
      'auth/refresh',
      config,
    );
    expect(response.status).toBe(401);
    clearsCookies(response);
  });
});
