'use client';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import { UPLOAD_RULES, type SettlementStatus } from '@/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminCommissionQueryKeys } from '@/features/admin-commissions/hooks';
import { toApiError } from '@/lib/api-error';

import { adminSettlementsApi } from './api';

export const adminSettlementQueryKeys = {
  all: ['admin', 'settlements'] as const,
  list: (status: SettlementStatus | undefined) =>
    ['admin', 'settlements', 'list', status ?? 'ALL'] as const,
  detail: (id: string) => ['admin', 'settlements', 'detail', id] as const,
  workerCommissions: (workerId: string) => ['admin', 'worker-commissions', workerId] as const,
};

/** Screenshot links stop working after this long, so the list is fetched again well before. */
const PROOF_LINK_TTL_MS = (UPLOAD_RULES.PAYMENT_PROOF.readUrlTtlSeconds ?? 300) * 1000;

/** One filter of "পরিশোধ যাচাই", "পরের" loads the next page. */
export function useAdminSettlements(
  status: SettlementStatus | undefined,
  pageSize = DEFAULT_PAGE_SIZE,
) {
  return useInfiniteQuery({
    queryKey: [...adminSettlementQueryKeys.list(status), pageSize],
    queryFn: ({ pageParam }) => adminSettlementsApi.list(status, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    refetchInterval: PROOF_LINK_TTL_MS / 2,
  });
}

export function useAdminSettlement(id: string) {
  return useQuery({
    queryKey: adminSettlementQueryKeys.detail(id),
    queryFn: () => adminSettlementsApi.get(id),
    refetchInterval: PROOF_LINK_TTL_MS / 2,
  });
}

/** The worker's newest commissions, to name the jobs behind a payment. */
export function useWorkerCommissions(workerId: string) {
  return useQuery({
    queryKey: adminSettlementQueryKeys.workerCommissions(workerId),
    queryFn: () => adminSettlementsApi.workerCommissions(workerId),
  });
}

export function useReviewSettlement() {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: adminSettlementQueryKeys.all });
    // An approval pays the commissions; a rejection lets them be waived.
    void queryClient.invalidateQueries({ queryKey: adminCommissionQueryKeys.all });
  };
  return useMutation({
    mutationFn: adminSettlementsApi.review,
    onSuccess: refresh,
    onError: (error) => {
      // Another admin was faster: show what they decided.
      if (toApiError(error).code === 'SETTLEMENT_ALREADY_REVIEWED') refresh();
    },
  });
}
