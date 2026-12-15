import type { AdminOrderDetail, ReviewOrderPaymentBody } from '@/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { toApiError } from '@/lib/api-error';

import type { OrderActionRequest } from './actions';
import { adminOrdersApi, type AdminOrderFilter } from './api';

const queryKeys = {
  list: (filter: AdminOrderFilter) => ['admin', 'orders', 'list', filter] as const,
  detail: (id: string) => ['admin', 'orders', 'detail', id] as const,
};

/** One filter of the admin's "অর্ডার", the next page as it scrolls. */
export function useAdminOrders(filter: AdminOrderFilter) {
  return useInfiniteQuery({
    queryKey: queryKeys.list(filter),
    queryFn: ({ pageParam }) => adminOrdersApi.list(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useAdminOrder(id: string) {
  return useQuery({ queryKey: queryKeys.detail(id), queryFn: () => adminOrdersApi.get(id) });
}

/** The order is not any more what the screen showed. */
export const isOrderConflict = (code: string) =>
  code === 'ORDER_STATUS_CONFLICT' ||
  code === 'ORDER_PAYMENT_ALREADY_REVIEWED' ||
  code === 'ORDER_PAYMENT_NOT_VERIFIED';

/** Shows the changed order at once. When the buyer or another admin was faster, reads it again. */
function useOrderChange<Request>(
  id: string,
  send: (id: string, request: Request) => Promise<AdminOrderDetail>,
) {
  const queryClient = useQueryClient();
  const refreshLists = () => {
    // Order lists, product stock (CONFIRM takes it, CANCEL gives it back), the dashboard.
    void queryClient.invalidateQueries({
      queryKey: ['admin'],
      predicate: (query) => query.queryKey[2] !== 'detail',
    });
    void queryClient.invalidateQueries({ queryKey: ['shop'] });
  };
  return useMutation({
    mutationFn: (request: Request) => send(id, request),
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.detail(id), order);
      refreshLists();
    },
    onError: (error) => {
      if (!isOrderConflict(toApiError(error).code)) return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.detail(id) });
      refreshLists();
    },
  });
}

export const useAdminOrderAction = (id: string) =>
  useOrderChange<OrderActionRequest>(id, adminOrdersApi.act);
export const useReviewOrderPayment = (id: string) =>
  useOrderChange<ReviewOrderPaymentBody>(id, adminOrdersApi.reviewPayment);
