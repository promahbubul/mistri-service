import {
  adminProductSchema,
  dataResponse,
  paginatedResponse,
  storeSalesSchema,
  storeSchema,
  type Store,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { toApiError } from '@/lib/api-error';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';

import { changedStore, NEW_STORE, storeFormSchema, toStoreFormValues } from './schemas';

const SAVED: Store = {
  id: 2,
  nameBn: 'রহিম হার্ডওয়্যার',
  isOwn: false,
  ownerName: 'রহিম',
  phone: '+8801712345678',
  address: null,
  note: null,
  isActive: true,
  productCount: 3,
  createdAt: '2026-12-01T04:00:00.000Z',
  updatedAt: '2026-12-01T04:00:00.000Z',
};

describe('store form', () => {
  it('turns blanks into null and a local number into +880…', () => {
    expect(
      storeFormSchema.parse({ ...NEW_STORE, nameBn: ' করিম স্টোর ', phone: '01712345678' }),
    ).toEqual({
      nameBn: 'করিম স্টোর',
      ownerName: null,
      phone: '+8801712345678',
      address: null,
      note: null,
      isActive: true,
    });
    expect(storeFormSchema.safeParse(NEW_STORE).error?.issues[0]?.path).toEqual(['nameBn']);
  });

  it('sends only what changed', () => {
    expect(toStoreFormValues(SAVED).phone).toBe('01712345678');
    const same = storeFormSchema.parse(toStoreFormValues(SAVED));
    expect(changedStore(SAVED, same)).toBeNull();
    expect(changedStore(SAVED, { ...same, address: 'বাজার', isActive: false })).toEqual({
      address: 'বাজার',
      isActive: false,
    });
  });
});

describe('admin stores (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const ADMIN = '01300000100';
  const MANAGER = '01300000107';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });

  const list = async () =>
    (await apiRequest({ url: '/admin/stores' }, dataResponse(z.array(storeSchema)), client)).data;
  const create = (data: unknown) =>
    apiRequest({ url: '/admin/stores', method: 'POST', data }, dataResponse(storeSchema), client);
  const update = (id: number, data: unknown) =>
    apiRequest(
      { url: `/admin/stores/${id}`, method: 'PATCH', data },
      dataResponse(storeSchema),
      client,
    );
  const remove = (id: number) => client.delete(`/admin/stores/${id}`);
  const products = () =>
    apiRequest(
      { url: '/admin/products', params: { limit: 50 } },
      paginatedResponse(adminProductSchema),
      client,
    );
  const sales = (params: Record<string, unknown>) =>
    apiRequest({ url: '/admin/stores/sales', params }, dataResponse(storeSalesSchema), client);
  /** The api error a request ends with. */
  const failure = (request: Promise<unknown>) =>
    request.then(
      () => {
        throw new Error('expected a failure');
      },
      (error: unknown) => toApiError(error),
    );

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn(ADMIN));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('lists our own store first, with its products counted', async () => {
    const stores = await list();
    expect(stores[0]).toMatchObject({ isOwn: true, nameBn: 'নিজের দোকান' });
    expect(stores.every((store) => store.productCount > 0)).toBe(true);
  });

  it('adds a store, refuses the same name again, and keeps our own open', async () => {
    const { data } = await create({ nameBn: 'করিম স্টোর', phone: '01712345678' });
    expect(data).toMatchObject({ nameBn: 'করিম স্টোর', phone: '+8801712345678', isOwn: false });
    expect((await failure(create({ nameBn: 'করিম স্টোর' }))).code).toBe('STORE_NAME_TAKEN');

    const own = (await list()).find((store) => store.isOwn)!;
    expect((await failure(update(own.id, { isActive: false }))).code).toBe('OWN_STORE_LOCKED');
    expect((await failure(remove(own.id))).code).toBe('OWN_STORE_LOCKED');
  });

  it('deletes only a store with no products', async () => {
    const used = (await list()).find((store) => !store.isOwn)!;
    expect((await failure(remove(used.id))).code).toBe('STORE_IN_USE');
    const { data: empty } = await create({ nameBn: 'খালি দোকান' });
    await remove(empty.id);
    expect((await list()).some((store) => store.id === empty.id)).toBe(false);
  });

  it('shows the cost price to the admin only', async () => {
    expect((await products()).data[0]).toHaveProperty('costPrice');
    await signIn(MANAGER);
    expect((await products()).data[0]).not.toHaveProperty('costPrice');
    expect(await list()).not.toHaveLength(0);
  });

  it('sums delivered orders per store and product, for the admin only', async () => {
    const day = (daysAgo: number) =>
      new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
    const range = { from: day(60), to: day(0) };
    const { data } = await sales(range);
    // Two delivered orders: 70 tk of wire, 4 switches and 2 bulbs, then 50 tk more of wire.
    expect(data.totals).toEqual({
      quantity: 76,
      revenue: 299_000,
      cost: 239_200,
      profit: 59_800,
      unpricedQuantity: 0,
      payable: 0,
    });
    expect(data.stores).toHaveLength(1);
    expect(data.products[0]).toMatchObject({ quantity: 70, revenue: 245_000 });

    await signIn(MANAGER);
    expect((await failure(sales(range))).status).toBe(403);
  });
});
