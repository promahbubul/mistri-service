import type {
  CancelOrderBody,
  OrderDetail,
  OrderStatus,
  ResubmitOrderPaymentBody,
} from '@/contracts';
import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Alert } from 'react-native';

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
  // Not under 'shop': a changed price reloads the products, never the orders.
  orders: ['orders', 'list'] as const,
  orderList: (status: OrderStatus | undefined) => ['orders', 'list', status ?? 'ALL'] as const,
  order: (id: string) => ['orders', 'detail', id] as const,
};

/** One page at a time (cursor), loading the next as the list scrolls. */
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
        isRefetching: results.some((r) => r.isRefetching),
        refetch: () => results.forEach((r) => void r.refetch()),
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
    // Here and not in the screen: the cart must be emptied even if the buyer has left the screen.
    onSuccess: () => {
      useCart.getState().clear();
      void queryClient.invalidateQueries({ queryKey: shopQueryKeys.orders });
    },
    onError: (error) => {
      const { code } = toApiError(error);
      if (code === 'ORDER_PRICE_CHANGED' || code === 'PRODUCT_UNAVAILABLE') {
        void queryClient.invalidateQueries({ queryKey: shopQueryKeys.all });
      }
    },
  });
}

/** "আমার অর্ডার", one page at a time. */
export function useOrderList(status: OrderStatus | undefined) {
  return useInfiniteQuery({
    queryKey: shopQueryKeys.orderList(status),
    queryFn: ({ pageParam }) => shopApi.orders(status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useOrder(id: string) {
  return useQuery({ queryKey: shopQueryKeys.order(id), queryFn: () => shopApi.order(id) });
}

/** Shows the changed order at once. When the admin was faster (409), reads it again. */
function useOrderChange<Body>(id: string, send: (id: string, body: Body) => Promise<OrderDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Body) => send(id, body),
    onSuccess: (order) => {
      queryClient.setQueryData(shopQueryKeys.order(id), order);
      void queryClient.invalidateQueries({ queryKey: shopQueryKeys.orders });
    },
    onError: (error) => {
      if (toApiError(error).code !== 'ORDER_STATUS_CONFLICT') return;
      // The form disappears with the fresh order, so the reason is said here.
      Alert.alert('অর্ডার', toApiError(error).message);
      void queryClient.invalidateQueries({ queryKey: shopQueryKeys.order(id) });
      void queryClient.invalidateQueries({ queryKey: shopQueryKeys.orders });
    },
  });
}

export const useCancelOrder = (id: string) =>
  useOrderChange<CancelOrderBody>(id, shopApi.cancelOrder);

export const useResubmitPayment = (id: string) =>
  useOrderChange<ResubmitOrderPaymentBody>(id, shopApi.resubmitPayment);
