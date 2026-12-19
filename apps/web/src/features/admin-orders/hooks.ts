'use client';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import type { AdminOrderDetail, AdminUpdateOrderBody, ReviewOrderPaymentBody } from '@/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { adminProductQueryKeys } from '@/features/admin-products/hooks';
import { shopQueryKeys } from '@/features/shop/hooks';
import { toApiError } from '@/lib/api-error';

import type { OrderActionRequest } from './actions';
import { adminOrdersApi, type AdminOrderFilter } from './api';

const queryKeys = {
  lists: ['admin', 'orders', 'list'] as const,
  list: (filter: AdminOrderFilter) => ['admin', 'orders', 'list', filter] as const,
  detail: (id: string) => ['admin', 'orders', 'detail', id] as const,
};

/** One filter of the admin's "অর্ডার"; "পরের" loads the next page. */
export function useAdminOrders(filter: AdminOrderFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.list(filter), pageSize],
    queryFn: ({ pageParam }) => adminOrdersApi.list(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

/** `enabled: false` waits, e.g. until a row menu opens. */
export function useAdminOrder(id: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.detail(id),
    queryFn: () => adminOrdersApi.get(id),
    enabled,
  });
}

/** Shows the changed order at once. When the buyer or another admin was faster, reads it again. */
function useOrderChange<Request>(
  id: string,
  send: (id: string, request: Request) => Promise<AdminOrderDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: Request) => send(id, request),
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.detail(id), order);
      void queryClient.invalidateQueries({ queryKey: queryKeys.lists });
      // CONFIRM takes stock and CANCEL gives it back.
      void queryClient.invalidateQueries({ queryKey: adminProductQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: shopQueryKeys.all });
    },
    onError: (error) => {
      const { code, message } = toApiError(error);
      if (!isOrderConflict(code)) return;
      // The form disappears with the fresh order, so the reason is said here.
      toast.error(message);
      void queryClient.invalidateQueries({ queryKey: queryKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.lists });
    },
  });
}

/** The order is not any more what the page showed. */
export const isOrderConflict = (code: string) =>
  code === 'ORDER_STATUS_CONFLICT' ||
  code === 'ORDER_PAYMENT_ALREADY_REVIEWED' ||
  code === 'ORDER_PAYMENT_NOT_VERIFIED';

export const useAdminOrderAction = (id: string) =>
  useOrderChange<OrderActionRequest>(id, adminOrdersApi.act);

export const useAdminUpdateOrder = (id: string) =>
  useOrderChange<AdminUpdateOrderBody>(id, adminOrdersApi.update);

export const useReviewOrderPayment = (id: string) =>
  useOrderChange<ReviewOrderPaymentBody>(id, adminOrdersApi.reviewPayment);
