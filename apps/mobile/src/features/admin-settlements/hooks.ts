import { UPLOAD_RULES, type SettlementStatus } from '@/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { toApiError } from '@/lib/api-error';

import { adminSettlementsApi } from './api';

const queryKeys = {
  list: (status: SettlementStatus | undefined) =>
    ['admin', 'settlements', 'list', status ?? 'ALL'] as const,
  workerCommissions: (workerId: string) => ['admin', 'worker-commissions', workerId] as const,
};

/** Screenshot links stop working after this long, so the list is fetched again well before. */
const PROOF_LINK_TTL_MS = (UPLOAD_RULES.PAYMENT_PROOF.readUrlTtlSeconds ?? 300) * 1000;

export function useAdminSettlements(status: SettlementStatus | undefined) {
  return useInfiniteQuery({
    queryKey: queryKeys.list(status),
    queryFn: ({ pageParam }) => adminSettlementsApi.list(status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    refetchInterval: PROOF_LINK_TTL_MS / 2,
  });
}

/** Asked once per worker, however many of their payments are on the screen. */
export function useWorkerCommissions(workerId: string) {
  return useQuery({
    queryKey: queryKeys.workerCommissions(workerId),
    queryFn: () => adminSettlementsApi.workerCommissions(workerId),
  });
}

export function useReviewSettlement() {
  const queryClient = useQueryClient();
  // Payments, the commissions they pay and the dashboard numbers.
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin'] });
  return useMutation({
    mutationFn: adminSettlementsApi.review,
    onSuccess: refresh,
    onError: (error) => {
      // Another admin was faster: show what they decided.
      if (toApiError(error).code === 'SETTLEMENT_ALREADY_REVIEWED') refresh();
    },
  });
}
