'use client';

import type { CommissionStatus } from '@mistri/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { earningsQueryKeys } from '@/features/earnings/hooks';
import { workerDashboardQueryKey } from '@/features/worker-dashboard/hooks';

import { commissionsApi } from './api';

export const commissionQueryKeys = {
  all: ['commissions'] as const,
  list: (status: CommissionStatus | undefined) => ['commissions', 'list', status ?? 'ALL'] as const,
  due: ['commissions', 'due'] as const,
  paymentAccounts: ['payment-accounts'] as const,
};

/** One filter of "কমিশন ও বকেয়া", "আরও দেখুন" loads the next page. */
export function useCommissionList(status: CommissionStatus | undefined) {
  return useInfiniteQuery({
    queryKey: commissionQueryKeys.list(status),
    queryFn: ({ pageParam }) => commissionsApi.list(status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useDueCommissions() {
  return useQuery({ queryKey: commissionQueryKeys.due, queryFn: commissionsApi.due });
}

export function usePaymentAccounts() {
  return useQuery({
    queryKey: commissionQueryKeys.paymentAccounts,
    queryFn: commissionsApi.paymentAccounts,
  });
}

/** After paying, the commission lists, the payments sent and the dashboard are out of date. */
export function useCreateSettlement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: commissionsApi.createSettlement,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: commissionQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: earningsQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: workerDashboardQueryKey });
    },
  });
}
