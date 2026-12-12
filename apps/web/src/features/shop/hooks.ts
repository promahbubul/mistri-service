'use client';

import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { toApiError } from '@/lib/api-error';

import { shopApi } from './api';
import type { CartLine } from './cart';
import { useCart } from './cart-store';
import type { ProductFilters } from './filters';

export const shopQueryKeys = {
  all: ['shop'] as const,
  products: (filters: ProductFilters, limit?: number) =>
    ['shop', 'products', filters, limit] as const,
  product: (id: string) => ['shop', 'product', id] as const,
  settings: ['shop', 'settings'] as const,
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

const productQuery = (id: string) =>
  queryOptions({ queryKey: shopQueryKeys.product(id), queryFn: () => shopApi.product(id) });

export function useProduct(id: string) {
  return useQuery(productQuery(id));
}

/** The cart with each product as it is now. `lines` is undefined until every product answered. */
export function useCartLines() {
  const items = useCart((state) => state.items);
  return useQueries({
    queries: items.map((item) => productQuery(item.productId)),
    combine: (results) => {
      const gone = (error: unknown) => error !== null && toApiError(error).status === 404;
      const failed = results.filter((r) => r.isError && !r.data && !gone(r.error));
      const waiting = results.some((r) => r.isPending);
      const lines = items.map((item, i): CartLine => ({
        item,
        product: gone(results[i]?.error ?? null) ? null : (results[i]?.data ?? null),
      }));
      return {
        lines: waiting || failed.length > 0 ? undefined : lines,
        error: failed[0]?.error ?? null,
        isRefetching: failed.some((r) => r.isRefetching),
        retry: () => failed.forEach((r) => void r.refetch()),
      };
    },
  });
}

export function useShopSettings() {
  return useQuery({ queryKey: shopQueryKeys.settings, queryFn: shopApi.settings });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: shopApi.createOrder,
    // Here and not in the page: the cart must be emptied even if the buyer has left the page.
    onSuccess: () => useCart.getState().clear(),
    onError: (error) => {
      const { code } = toApiError(error);
      if (code === 'ORDER_PRICE_CHANGED' || code === 'PRODUCT_UNAVAILABLE') {
        void queryClient.invalidateQueries({ queryKey: shopQueryKeys.all });
      }
    },
  });
}
