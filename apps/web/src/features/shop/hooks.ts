'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { shopApi } from './api';
import type { ProductFilters } from './filters';

export const shopQueryKeys = {
  products: (filters: ProductFilters, limit?: number) =>
    ['shop', 'products', filters, limit] as const,
  product: (id: string) => ['shop', 'product', id] as const,
};

/** One page at a time (cursor); "আরও পণ্য দেখুন" loads the next. */
export function useProductList(filters: ProductFilters, limit?: number) {
  return useInfiniteQuery({
    queryKey: shopQueryKeys.products(filters, limit),
    queryFn: ({ pageParam }) => shopApi.products(filters, pageParam, limit),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useProduct(id: string) {
  return useQuery({ queryKey: shopQueryKeys.product(id), queryFn: () => shopApi.product(id) });
}
