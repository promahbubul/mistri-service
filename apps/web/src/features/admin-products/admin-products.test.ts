import {
  adminProductSchema,
  dataResponse,
  paginatedResponse,
  productSchema,
  signUploadResponseSchema,
} from '@/contracts';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { apiRequest, createApiClient } from '@/lib/api-client';
import { createHandlers, MOCK_PASSWORD, resetMockDb } from '@/mocks/handlers';
import { MOCK_PRODUCTS } from '@/mocks/shop';

import {
  changedProduct,
  formField,
  moveForward,
  NEW_PRODUCT,
  productFormSchema,
  toFormValues,
  toProductBody,
} from './schemas';

const wire = MOCK_PRODUCTS[0]!;
const photo = (key: string) => ({ key, previewUrl: `blob:${key}` });
const valid = {
  ...NEW_PRODUCT,
  nameBn: ' তার ',
  price: '৩৫.৫',
  costPrice: '২৮',
  storeId: '1',
  stock: '১,০০০',
  skillIds: [1],
  images: [photo('a')],
};

describe('product form', () => {
  const errorFields = (changes: Partial<typeof NEW_PRODUCT>) =>
    (productFormSchema.safeParse({ ...valid, ...changes }).error?.issues ?? []).map(
      (issue) => issue.path[0],
    );

  it('turns taka and Bangla digits into the api body', () => {
    expect(toProductBody(productFormSchema.parse(valid), true)).toEqual({
      nameBn: 'তার',
      description: null,
      price: 3_550,
      costPrice: 2_800,
      storeId: 1,
      unit: 'PIECE',
      stock: 1_000,
      sortOrder: 0,
      isActive: true,
      skillIds: [1],
      imageKeys: ['a'],
    });
  });

  it('asks for every required field of an empty form', () => {
    const fields = productFormSchema.safeParse(NEW_PRODUCT).error?.issues.map((i) => i.path[0]);
    expect(new Set(fields)).toEqual(
      new Set(['nameBn', 'price', 'storeId', 'stock', 'skillIds', 'images']),
    );
  });

  it('leaves the cost price out for a manager and blank as none', () => {
    const data = productFormSchema.parse({ ...valid, costPrice: ' ' });
    expect(data.costPrice).toBeNull();
    expect(toProductBody(data, false)).not.toHaveProperty('costPrice');
    expect(errorFields({ costPrice: '২৮.৫০৫' })).toEqual(['costPrice']);
  });

  it('keeps the api limits', () => {
    expect(errorFields({ price: '0' })).toEqual(['price']);
    expect(errorFields({ price: '100000.01' })).toEqual(['price']);
    expect(errorFields({ stock: '-1' })).toEqual(['stock']);
    expect(errorFields({ stock: '2.5' })).toEqual(['stock']);
    expect(errorFields({ stock: '100001' })).toEqual(['stock']);
    expect(errorFields({ sortOrder: '10001' })).toEqual(['sortOrder']);
    const six = ['1', '2', '3', '4', '5', '6'].map(photo);
    expect(errorFields({ images: six })).toEqual(['images']);
  });

  it('sends only what changed', () => {
    const same = toProductBody(productFormSchema.parse(toFormValues(wire)), true);
    expect(changedProduct(wire, same)).toBeNull();
    expect(changedProduct(wire, { ...same, price: 4_000 })).toEqual({ price: 4_000 });
    expect(changedProduct(wire, { ...same, storeId: 2, costPrice: null })).toEqual({
      storeId: 2,
      costPrice: null,
    });
    const reordered = [...same.imageKeys].reverse();
    expect(changedProduct(wire, { ...same, imageKeys: reordered })).toEqual({
      imageKeys: reordered,
    });
    // Categories have no order.
    const two = MOCK_PRODUCTS[1]!;
    const body = toProductBody(productFormSchema.parse(toFormValues(two)), true);
    expect(changedProduct(two, { ...body, skillIds: [...body.skillIds].reverse() })).toBeNull();
  });

  it('moves a picture one place forward', () => {
    expect(moveForward(['a', 'b', 'c'], 2)).toEqual(['a', 'c', 'b']);
    expect(moveForward(['a', 'b'], 1)).toEqual(['b', 'a']);
    expect(moveForward(['a', 'b'], 0)).toEqual(['a', 'b']);
  });

  it('knows where an api error belongs', () => {
    expect(formField('imageKeys.2')).toBe('images');
    expect(formField('price')).toBe('price');
    expect(formField('other')).toBeNull();
  });
});

describe('admin products (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  const client = createApiClient({ baseURL: BASE });
  const signIn = (phone: string) => client.post('/auth/login', { phone, password: MOCK_PASSWORD });
  const list = (params: Record<string, unknown> = {}) =>
    apiRequest(
      { url: '/admin/products', params: { limit: 50, ...params } },
      paginatedResponse(adminProductSchema),
      client,
    );
  const save = (method: 'POST' | 'PATCH', data: unknown, id?: string) =>
    apiRequest(
      { url: id ? `/admin/products/${id}` : '/admin/products', method, data },
      dataResponse(adminProductSchema),
      client,
    );
  const shopProduct = (id: string) =>
    apiRequest({ url: `/products/${id}` }, dataResponse(productSchema), client);
  const sign = () =>
    apiRequest(
      {
        url: '/uploads/sign',
        method: 'POST',
        data: { purpose: 'PRODUCT', contentType: 'image/jpeg', sizeBytes: 1_000 },
      },
      dataResponse(signUploadResponseSchema),
      client,
    );
  const newBody = (key: string) =>
    toProductBody(productFormSchema.parse({ ...valid, images: [photo(key)] }), true);

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => signIn('01300000100'));
  afterEach(() => resetMockDb());
  afterAll(() => server.close());

  it('adds a product that the shop then sells', async () => {
    const { key } = (await sign()).data;
    const { data } = await save('POST', newBody(key));
    expect(data).toMatchObject({ nameBn: 'তার', price: 3_550, images: [{ key }] });
    expect((await shopProduct(data.id)).data.nameBn).toBe('তার');
  });

  it('refuses a picture someone else uploaded', async () => {
    const other = wire.images[0]!.key.replace('000000000100/', '000000000101/');
    await expect(save('POST', newBody(other))).rejects.toMatchObject({
      details: [{ path: 'imageKeys.0' }],
    });
  });

  it('switches a product off: gone from the shop, still in the admin list', async () => {
    await save('PATCH', { isActive: false }, wire.id);
    await expect(shopProduct(wire.id)).rejects.toMatchObject({ code: 'PRODUCT_NOT_FOUND' });
    expect((await list({ isActive: false })).data.map((p) => p.id)).toEqual([wire.id]);
    expect((await list({ isActive: true })).data).toHaveLength(MOCK_PRODUCTS.length - 1);
  });

  it('drops one picture and keeps the rest', async () => {
    const keep = wire.images.slice(1);
    const { data } = await save('PATCH', { imageKeys: keep.map((image) => image.key) }, wire.id);
    expect(data.images).toEqual(keep);
  });

  it('filters by name, category and stock', async () => {
    expect((await list({ q: 'ইলেকট্রিক তার' })).data).toHaveLength(2);
    const gone = (await list({ inStock: false })).data;
    expect(gone.map((p) => p.stock)).toEqual([0, 0]);
    const paint = (await list({ skill: 5 })).data;
    expect(paint).toHaveLength(2);
    expect(paint.every((p) => p.skills.some((s) => s.id === 5))).toBe(true);
  });

  it('keeps everyone else out', async () => {
    await signIn('01300000101');
    await expect(list()).rejects.toMatchObject({ status: 403 });
    await expect(sign()).rejects.toMatchObject({ status: 403 });
  });
});
