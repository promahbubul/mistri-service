import axios, { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse } from 'axios';

import { createApiClient } from './api-client';
import { tokenStore } from './token-store';

jest.mock('./device-id', () => ({ deviceId: async () => null }));
jest.mock('./token-store', () => {
  let current: { accessToken: string; refreshToken: string } | null = null;
  return {
    tokenStore: {
      get: () => current,
      set: (tokens: typeof current) => {
        current = tokens;
      },
      clear: () => {
        current = null;
      },
    },
  };
});

type Handler = (url: string, auth: string | undefined) => AxiosResponse | Error;

/** Routes every request (the client's and the bare refresh call) through `handler`. */
function useFakeApi(handler: Handler) {
  const calls: string[] = [];
  const adapter: AxiosAdapter = async (config) => {
    const url = config.url ?? '';
    const auth = AxiosHeaders.from(config.headers).get('Authorization')?.toString();
    calls.push(`${url} ${auth ?? ''}`.trim());
    const result = handler(url, auth);
    if (result instanceof Error) throw result;
    if (result.status >= 400) {
      throw new AxiosError('fail', String(result.status), config, null, { ...result, config });
    }
    return { ...result, config };
  };
  axios.defaults.adapter = adapter;
  return calls;
}

const reply = (status: number, data: unknown): AxiosResponse =>
  ({ status, statusText: '', headers: {}, data }) as AxiosResponse;
const error401 = (code = 'UNAUTHENTICATED') => reply(401, { error: { code, message: 'x' } });
const tokens = (n: number) => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
});
const refreshed = reply(200, {
  data: {
    ...tokens(2),
    accessTokenExpiresAt: '2026-12-26T12:00:00.000Z',
    user: {
      id: '01a2a898-9993-72c9-8c17-8ec143fc8c49',
      phone: '+8801700000000',
      name: null,
      role: 'CUSTOMER',
      status: 'ACTIVE',
      avatarUrl: null,
      mustChangePassword: false,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  },
});

describe('api client session refresh', () => {
  beforeEach(() => tokenStore.set(tokens(1)));

  it('refreshes once on a 401 and retries with the new token', async () => {
    const calls = useFakeApi((url, auth) => {
      if (url === '/auth/refresh') return refreshed;
      return auth === 'Bearer access-2' ? reply(200, { data: 'ok' }) : error401();
    });
    const client = createApiClient({ baseURL: 'http://api.test' });

    await expect(client.get('/me')).resolves.toMatchObject({ data: { data: 'ok' } });
    expect(calls).toEqual(['/me Bearer access-1', '/auth/refresh', '/me Bearer access-2']);
    expect(tokenStore.get()).toEqual(tokens(2));
  });

  it('keeps the tokens when the refresh fails for lack of network', async () => {
    useFakeApi((url) => (url === '/auth/refresh' ? new Error('Network Error') : error401()));
    const onSessionExpired = jest.fn();
    const client = createApiClient({ baseURL: 'http://api.test', onSessionExpired });

    await expect(client.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(tokenStore.get()).toEqual(tokens(1));
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('ends the session when the refresh token is rejected', async () => {
    useFakeApi(() => error401());
    const onSessionExpired = jest.fn();
    const client = createApiClient({ baseURL: 'http://api.test', onSessionExpired });

    await expect(client.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(tokenStore.get()).toBeNull();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('does not refresh for a wrong password', async () => {
    const calls = useFakeApi(() => error401('INVALID_CREDENTIALS'));
    const client = createApiClient({ baseURL: 'http://api.test' });

    await expect(client.post('/me/password', {})).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(calls).toEqual(['/me/password Bearer access-1']);
  });
});
