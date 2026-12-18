/**
 * BFF (backend for frontend): every browser call to /api/v1/* comes here first and is forwarded to
 * apps/api. The browser never sees a token (IMPLEMENTATION_PLAN Phase C):
 * - the access token lives in an httpOnly cookie that only this server reads, and is sent to the
 *   API as `Authorization: Bearer …`
 * - the refresh token is the API's own httpOnly cookie (path /api/v1/auth), passed through as is
 * - token fields are removed from JSON before it reaches the browser
 *
 * CSRF: cookies are SameSite=Lax, and every request that changes something must come from our own
 * origin and carry JSON (a cross-site HTML form can do neither).
 */
import { authTokensResponseSchema, type AuthUser } from '@/contracts';

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
} from './session-cookies';

export interface BffConfig {
  /** apps/api origin, e.g. http://localhost:5000 (server-only env API_URL). */
  apiUrl: string;
  /** Secure cookies (HTTPS only) in production. */
  secureCookies: boolean;
}

/** Responses that start a session: login, register, refresh, a password change or reset. */
const SESSION_PATHS = new Set([
  'auth/login',
  'auth/register',
  'auth/refresh',
  'auth/password/reset',
  'me/password',
]);
const SAFE_METHODS = new Set(['GET', 'HEAD']);
/** Request headers worth forwarding; everything else (cookies, host…) is dropped. */
const FORWARD_HEADERS = [
  'accept',
  'accept-language',
  'content-type',
  'user-agent',
  // The sign-up guard (X-Device-Id).
  'x-device-id',
];

function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

function cookie(name: string, value: string, options: string[]): string {
  return [`${name}=${encodeURIComponent(value)}`, ...options].join('; ');
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

/** The host the browser used, behind Hostinger's proxy too. */
function requestHost(request: Request): string {
  return (
    request.headers.get('x-forwarded-host') ??
    request.headers.get('host') ??
    new URL(request.url).host
  );
}

/** Refuse writes that do not come from our own pages (see CSRF above). */
function csrfProblem(request: Request, body: ArrayBuffer | undefined): Response | null {
  if (SAFE_METHODS.has(request.method)) return null;
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== requestHost(request)) {
    return errorResponse(403, 'FORBIDDEN', 'এই অনুরোধ গ্রহণ করা যাচ্ছে না');
  }
  const hasBody = body !== undefined && body.byteLength > 0;
  const contentType = request.headers.get('content-type') ?? '';
  if (hasBody && !contentType.startsWith('application/json')) {
    return errorResponse(415, 'VALIDATION_ERROR', 'এই অনুরোধ গ্রহণ করা যাচ্ছে না');
  }
  return null;
}

function sessionCookies(
  user: AuthUser,
  accessToken: string,
  accessTokenExpiresAt: string,
  config: BffConfig,
): string[] {
  const common = ['HttpOnly', 'SameSite=Lax', ...(config.secureCookies ? ['Secure'] : [])];
  const accessMaxAge = Math.max(
    0,
    Math.floor((Date.parse(accessTokenExpiresAt) - Date.now()) / 1000),
  );
  return [
    cookie(ACCESS_COOKIE, accessToken, ['Path=/api/v1', `Max-Age=${accessMaxAge}`, ...common]),
    cookie(SESSION_COOKIE, user.role, ['Path=/', `Max-Age=${SESSION_MAX_AGE_SECONDS}`, ...common]),
  ];
}

function clearedSessionCookies(config: BffConfig): string[] {
  const common = ['HttpOnly', 'SameSite=Lax', ...(config.secureCookies ? ['Secure'] : [])];
  return [
    cookie(ACCESS_COOKIE, '', ['Path=/api/v1', 'Max-Age=0', ...common]),
    cookie(SESSION_COOKIE, '', ['Path=/', 'Max-Age=0', ...common]),
  ];
}

/** Forward one browser request to the API. `path` is what follows /api/v1/, each segment URL-encoded. */
export async function handleBffRequest(
  request: Request,
  path: string,
  config: BffConfig,
): Promise<Response> {
  // "." or ".." would let the URL below climb out of /api/v1 on the API.
  if (path.split('/').some((segment) => segment === '.' || segment === '..' || segment === '')) {
    return errorResponse(404, 'NOT_FOUND', 'পাওয়া যায়নি');
  }
  const body = SAFE_METHODS.has(request.method) ? undefined : await request.arrayBuffer();
  const refused = csrfProblem(request, body);
  if (refused) return refused;

  const headers = new Headers();
  for (const name of FORWARD_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) headers.set('x-forwarded-for', forwardedFor);

  const accessToken = readCookie(request, ACCESS_COOKIE);
  if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);
  // The refresh token only matters to the auth endpoints (the API reads it there).
  const refreshToken = readCookie(request, REFRESH_COOKIE);
  if (refreshToken && path.startsWith('auth/')) {
    headers.set('cookie', `${REFRESH_COOKIE}=${encodeURIComponent(refreshToken)}`);
  }

  const search = new URL(request.url).search;
  const target = `${config.apiUrl.replace(/\/$/, '')}/api/v1/${path}${search}`;

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      redirect: 'manual',
    });
  } catch {
    return errorResponse(502, 'INTERNAL_ERROR', 'সার্ভারে পৌঁছানো যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।');
  }

  const responseHeaders = new Headers();
  const contentType = upstream.headers.get('content-type');
  if (contentType) responseHeaders.set('content-type', contentType);
  const cacheControl = upstream.headers.get('cache-control');
  if (cacheControl) responseHeaders.set('cache-control', cacheControl);
  // The API's own cookie (the refresh token) goes back to the browser unchanged.
  for (const setCookie of upstream.headers.getSetCookie()) {
    responseHeaders.append('set-cookie', setCookie);
  }

  if (upstream.ok && SESSION_PATHS.has(path)) {
    const parsed = authTokensResponseSchema.safeParse(
      ((await upstream.json()) as { data?: unknown }).data,
    );
    if (!parsed.success) {
      return errorResponse(502, 'INTERNAL_ERROR', 'সার্ভার থেকে অপ্রত্যাশিত উত্তর এসেছে');
    }
    const { accessToken: newAccess, accessTokenExpiresAt, user } = parsed.data;
    for (const value of sessionCookies(user, newAccess, accessTokenExpiresAt, config)) {
      responseHeaders.append('set-cookie', value);
    }
    // No token reaches the browser: only the user and when the session needs refreshing.
    return Response.json(
      { data: { user, accessTokenExpiresAt } },
      { status: upstream.status, headers: responseHeaders },
    );
  }

  const sessionOver =
    (path === 'auth/logout' && upstream.ok) || (path === 'auth/refresh' && upstream.status === 401);
  if (sessionOver) {
    for (const value of clearedSessionCookies(config)) {
      responseHeaders.append('set-cookie', value);
    }
  }

  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
