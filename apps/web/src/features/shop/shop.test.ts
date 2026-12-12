import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { apiClient } from '@/lib/api-client';
import { createHandlers } from '@/mocks/handlers';
import { MOCK_PRODUCTS } from '@/mocks/shop';

import { shopApi } from './api';
import { filtersFromSearch, NO_FILTERS, searchFromFilters, skillHref } from './filters';
import { priceText, stockText } from './format';
import { productMetadata } from './seo';

const wire = MOCK_PRODUCTS[0]!;

describe('product filters in the URL', () => {
  it('reads and writes every filter', () => {
    const filters = { skill: 3, q: 'তার', inStockOnly: true };
    expect(filtersFromSearch(new URLSearchParams(searchFromFilters(filters)))).toEqual(filters);
    expect(searchFromFilters(NO_FILTERS)).toBe('');
    expect(skillHref(3)).toBe('/shop?skill=3');
  });

  it('ignores bad values instead of failing', () => {
    const filters = filtersFromSearch(new URLSearchParams(`skill=x&q=${'ক'.repeat(200)}&stock=2`));
    expect(filters).toEqual({ skill: undefined, q: 'ক'.repeat(100), inStockOnly: false });
    expect(filtersFromSearch(new URLSearchParams('q=%20'))).toEqual({
      ...NO_FILTERS,
      q: undefined,
      skill: undefined,
    });
  });
});

describe('product texts', () => {
  it('gives the price per unit', () => {
    expect(priceText({ price: 3500, unit: 'METER' })).toBe('৳৩৫/মিটার');
  });

  it('gives the stock number only when it is low', () => {
    expect(stockText({ stock: 0, unit: 'PIECE' })).toBe('স্টক শেষ');
    expect(stockText({ stock: 5, unit: 'PIECE' })).toBe('মাত্র ৫ পিস আছে');
    expect(stockText({ stock: 6, unit: 'PIECE' })).toBe('স্টকে আছে');
  });
});

describe('productMetadata', () => {
  it('shares the name, the price and the first picture', () => {
    const { title, description, openGraph } = productMetadata({ status: 'found', item: wire });
    expect(title).toBe(wire.nameBn);
    expect(description).toContain('দাম ৳৩৫/মিটার');
    expect(openGraph).toMatchObject({ images: [wire.images[0]!.url], siteName: 'মিস্ত্রী ২৪/৭' });
  });

  it('falls back to a general title and the site picture', () => {
    expect(productMetadata({ status: 'unavailable' })).toEqual({ title: 'শপের পণ্য' });
    expect(productMetadata({ status: 'missing' }).robots).toEqual({ index: false });
  });
});

describe('shop api (fake api)', () => {
  const BASE = 'http://localhost/api/v1';
  const server = setupServer(...createHandlers(BASE));
  beforeAll(() => {
    // The browser's relative address means nothing in Node.
    apiClient.defaults.baseURL = BASE;
    server.listen({ onUnhandledFrame: 'error' });
  });
  afterAll(() => server.close());

  it('pages through every product once', async () => {
    const first = await shopApi.products(NO_FILTERS, undefined);
    expect(first.data).toHaveLength(12);
    const second = await shopApi.products(NO_FILTERS, first.meta.nextCursor ?? undefined);
    expect(second.meta.nextCursor).toBeNull();
    expect([...first.data, ...second.data].map((p) => p.id)).toEqual(
      MOCK_PRODUCTS.map((p) => p.id),
    );
  });

  it('sends the skill, the name and the stock filter', async () => {
    const { data } = await shopApi.products({ skill: 1, q: 'টেপ', inStockOnly: false }, undefined);
    expect(data.map((p) => p.nameBn)).toEqual(['ইলেকট্রিক টেপ']);
    const inStock = await shopApi.products({ skill: 1, q: 'টেপ', inStockOnly: true }, undefined);
    expect(inStock.data).toEqual([]);
  });

  it('reads one product, and answers 404 for one that is not on sale', async () => {
    expect((await shopApi.product(wire.id)).nameBn).toBe(wire.nameBn);
    await expect(shopApi.product('none')).rejects.toMatchObject({
      status: 404,
      code: 'PRODUCT_NOT_FOUND',
    });
  });
});
