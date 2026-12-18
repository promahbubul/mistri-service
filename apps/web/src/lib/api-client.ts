/**
 * HTTP client for the web app.
 *
 * The browser never holds tokens (IMPLEMENTATION_PLAN Phase C): requests go to our own origin
 * (`/api/v1`), and the Next.js server (BFF, built in K3) adds the access token from the httpOnly
 * cookie and forwards them to the API. So this client only sends cookies, and on a 401 asks the
 * BFF to refresh the session once before giving up.
 */
import axios, {
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { z } from 'zod';

import { ApiError, toApiError, UNKNOWN_ERROR_MESSAGE } from './api-error';
import { DEVICE_ID_HEADER, deviceId } from './device-id';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api/v1';
const TIMEOUT_MS = 15_000;

/** Calls that must never trigger a refresh (they ARE the session calls). */
const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

export interface ApiClientOptions {
  baseURL?: string;
  /** Called once when the session cannot be refreshed; K3 sends the user to /login. */
  onSessionExpired?: () => void;
}

export function createApiClient({
  baseURL = API_BASE_URL,
  onSessionExpired,
}: ApiClientOptions = {}): AxiosInstance {
  const client = axios.create({
    baseURL,
    timeout: TIMEOUT_MS,
    withCredentials: true,
    headers: { Accept: 'application/json' },
  });

  // The sign-up guard counts accounts per device (only the auth calls need it, but it is cheap).
  client.interceptors.request.use((config) => {
    const id = deviceId();
    if (id) config.headers.set(DEVICE_ID_HEADER, id);
    return config;
  });

  // Several requests can fail with 401 at the same moment; they all wait for one refresh.
  let refreshing: Promise<void> | null = null;
  const refreshSession = () => {
    refreshing ??= client
      .post('/auth/refresh', {})
      .then(() => undefined)
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  };

  client.interceptors.response.use(undefined, async (error: unknown) => {
    const apiError = toApiError(error);
    const config = (axios.isAxiosError(error) ? error.config : undefined) as
      RetriableConfig | undefined;

    // A wrong password (e.g. the current one on /me/password) is a 401 too, but not an expired session.
    const canRefresh =
      apiError.status === 401 &&
      apiError.code !== 'INVALID_CREDENTIALS' &&
      config !== undefined &&
      !config._retried &&
      !NO_REFRESH_PATHS.some((path) => config.url?.startsWith(path));

    if (!canRefresh) throw apiError;

    try {
      await refreshSession();
    } catch {
      onSessionExpired?.();
      throw apiError;
    }
    config._retried = true;
    return client(config);
  });

  return client;
}

/**
 * The app-wide client. When the session cannot be refreshed, a full page load to /login
 * drops all cached data, and proxy.ts sees the cleared session cookie.
 */
export const apiClient = createApiClient({
  onSessionExpired: () => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.location.replace('/login');
    }
  },
});

/**
 * Send a request and check the response against a src/contracts schema, e.g.
 * `apiRequest({ url: '/me' }, dataResponse(meResponseSchema))`.
 * A response that does not match the contract becomes INVALID_RESPONSE instead of bad data on screen.
 */
export async function apiRequest<S extends z.ZodType>(
  config: AxiosRequestConfig,
  responseSchema: S,
  client: AxiosInstance = apiClient,
): Promise<z.output<S>> {
  const response = await client.request<unknown>(config);
  const parsed = responseSchema.safeParse(response.data);
  if (!parsed.success) {
    throw new ApiError({
      status: response.status,
      code: 'INVALID_RESPONSE',
      message: UNKNOWN_ERROR_MESSAGE,
    });
  }
  return parsed.data;
}
