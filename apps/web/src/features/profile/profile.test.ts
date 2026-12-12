import {
  buildUploadKey,
  dataResponse,
  meResponseSchema,
  myWorkerProfileSchema,
} from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { nameFormSchema } from './schemas';

describe('name form', () => {
  it('trims the name and asks for a real one', () => {
    expect(nameFormSchema.parse({ name: '  রহিমা খাতুন ' })).toEqual({ name: 'রহিমা খাতুন' });
    expect(nameFormSchema.safeParse({ name: ' ' }).success).toBe(false);
    expect(nameFormSchema.safeParse({}).success).toBe(false);
  });
});

describe('PATCH /me (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const me = dataResponse(meResponseSchema);
  const getMe = async () => (await apiRequest({ url: '/me' }, me, client)).data;
  const update = async (data: unknown) =>
    (await apiRequest({ url: '/me', method: 'PATCH', data }, me, client)).data;
  const FILE = '0193b3c4-0000-7000-8000-0000000000f1';

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('changes the name and nothing else', async () => {
    await signIn('01300000101');
    const before = await getMe();
    await update({ name: 'রহিমা খাতুন' });
    expect(await getMe()).toEqual({ ...before, name: 'রহিমা খাতুন' });
  });

  it('changes a worker’s name on the worker profile too', async () => {
    await signIn('01300000102');
    await update({ name: 'করিম মিয়া' });
    const { data } = await apiRequest(
      { url: '/workers/me' },
      dataResponse(myWorkerProfileSchema),
      client,
    );
    expect(data.name).toBe('করিম মিয়া');
  });

  it('takes only the caller’s own photo', async () => {
    await signIn('01300000101');
    const { id } = await getMe();
    const { avatarUrl } = await update({ avatarKey: buildUploadKey('AVATAR', id, FILE) });
    expect(avatarUrl).toContain(FILE);
    await expect(update({ avatarKey: buildUploadKey('AVATAR', FILE, FILE) })).rejects.toMatchObject(
      { status: 400 },
    );
    await expect(update({})).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});
