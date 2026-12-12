import { dataResponse, shopSettingsSchema } from '@mistri/shared';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { shopSettingsFormSchema, toShopForm } from './schemas';

describe('delivery charge form', () => {
  it('reads taka in Bangla or English digits as poisha', () => {
    const read = (homeDeliveryFee: string) =>
      shopSettingsFormSchema.safeParse({ homeDeliveryFee }).data?.homeDeliveryFee;
    expect(read('৬০')).toBe(6_000);
    expect(read('49.5')).toBe(4_950);
    expect(read('0')).toBe(0);
    expect(read('১,০০০')).toBe(100_000);
    for (const wrong of ['', '-5', 'ষাট', '1000.01']) expect(read(wrong)).toBeUndefined();
    expect(toShopForm({ homeDeliveryFee: 4_950 })).toEqual({ homeDeliveryFee: '49.5' });
  });
});

describe('delivery charge (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const call = async (url: string, method = 'GET', data?: object) =>
    (await apiRequest({ url, method, data }, dataResponse(shopSettingsSchema), client)).data;
  const save = (homeDeliveryFee: number) =>
    call('/admin/shop/settings', 'PATCH', { homeDeliveryFee });

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('changes what the shop charges', async () => {
    const before = await call('/shop/settings');
    await signIn('01300000100');
    expect(await save(7_500)).toEqual({ homeDeliveryFee: 7_500 });
    expect(await call('/shop/settings')).toEqual({ homeDeliveryFee: 7_500 });
    await expect(save(100_001)).rejects.toMatchObject({ status: 400 });
    resetMockDb();
    expect(await call('/shop/settings')).toEqual(before);
  });

  it('keeps everyone else out', async () => {
    await signIn('01300000101');
    await expect(save(0)).rejects.toMatchObject({ status: 403 });
  });
});
