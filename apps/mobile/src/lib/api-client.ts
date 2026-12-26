/**
 * HTTP client for the mobile app (IMPLEMENTATION_PLAN Phase C): the access token goes in the
 * Authorization header; on a 401 the refresh token (sent in the body, mobile only) gets a new
 * pair once, and the request is retried. If that fails too, the session is over.
 */
import { authTokensResponseSchema, dataResponse, DEVICE_ID_HEADER } from '@/contracts';
import axios, {
  create,
  type AxiosAdapter,
  isAxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { z } from 'zod';

import { mockAdapter as fakeApiAdapter } from '../mocks/mock-api';

import { ApiError, toApiError, UNKNOWN_ERROR_MESSAGE } from './api-error';
import { deviceId } from './device-id';
import { tokenStore } from './token-store';

/** e.g. http://192.168.0.10:5000/api/v1 in development (the phone must reach your computer). */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1';
const TIMEOUT_MS = 15_000;
/** Tells the API to put the refresh token in the body (the web gets a cookie instead). */
const CLIENT_HEADERS = { Accept: 'application/json', 'x-client': 'mobile' };

/**
 * With EXPO_PUBLIC_API_MOCKING=enabled every call is answered by src/mocks (no apps/api needed).
 * Otherwise axios uses its normal adapter (the mocks are a few KB of fake data in the bundle).
 */
export const API_MOCKING = process.env.EXPO_PUBLIC_API_MOCKING === 'enabled';
const mockAdapter: AxiosAdapter | undefined = API_MOCKING ? fakeApiAdapter : undefined;

/** Calls that must never trigger a refresh (they ARE the session calls). */
const NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/otp',
  '/auth/password/reset',
  '/auth/refresh',
  '/auth/logout',
];

const refreshResponseSchema = dataResponse(authTokensResponseSchema);

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

export interface ApiClientOptions {
  baseURL?: string;
  /** Called once when the session cannot be refreshed; the app goes back to login. */
  onSessionExpired?: () => void;
}

export function createApiClient({
  baseURL = API_BASE_URL,
  onSessionExpired,
}: ApiClientOptions = {}): AxiosInstance {
  const client = create({
    baseURL,
    timeout: TIMEOUT_MS,
    headers: CLIENT_HEADERS,
    adapter: mockAdapter,
  });

  client.interceptors.request.use(async (config) => {
    const tokens = tokenStore.get();
    if (tokens) config.headers.set('Authorization', `Bearer ${tokens.accessToken}`);
    // The sign-up guard counts accounts per device.
    const id = await deviceId();
    if (id) config.headers.set(DEVICE_ID_HEADER, id);
    return config;
  });

  // Several requests can fail with 401 at the same moment; they all wait for one refresh.
  let refreshing: Promise<void> | null = null;
  const refreshSession = () => {
    refreshing ??= (async () => {
      const refreshToken = tokenStore.get()?.refreshToken;
      if (!refreshToken) throw new Error('No refresh token');
      // A bare axios call, so this request never goes through the 401 handling below.
      const response = await axios.post(
        '/auth/refresh',
        { refreshToken },
        { baseURL, timeout: TIMEOUT_MS, headers: CLIENT_HEADERS, adapter: mockAdapter },
      );
      const { data } = refreshResponseSchema.parse(response.data);
      if (!data.refreshToken) throw new Error('Refresh response without a refresh token');
      tokenStore.set({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  };

  client.interceptors.response.use(undefined, async (error: unknown) => {
    const apiError = toApiError(error);
    const config = (isAxiosError(error) ? error.config : undefined) as RetriableConfig | undefined;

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
    } catch (refreshError) {
      // Only an answer that the refresh token is no good ends the session. No network, a timeout
      // or a server error keeps the tokens, so a weak signal never signs the user out.
      const status = toApiError(refreshError).status;
      if (status === 400 || status === 401 || status === 403) {
        tokenStore.clear();
        onSessionExpired?.();
      }
      throw apiError;
    }
    config._retried = true;
    return client(config);
  });

  return client;
}

/** Set by the session provider: what to do when the session cannot be refreshed. */
let sessionExpiredListener: (() => void) | null = null;
export function onSessionExpired(listener: (() => void) | null): void {
  sessionExpiredListener = listener;
}

/** The app-wide client. */
export const apiClient = createApiClient({ onSessionExpired: () => sessionExpiredListener?.() });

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
