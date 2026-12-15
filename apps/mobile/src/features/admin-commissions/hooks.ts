import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { toApiError } from '@/lib/api-error';

import { adminCommissionsApi } from './api';
import type { CommissionFilter } from './filters';

/** One filter of the admin's "কমিশন", of everyone or one worker. */
export function useAdminCommissions(filter: CommissionFilter, workerId: string | undefined) {
  return useInfiniteQuery({
    queryKey: ['admin', 'commissions', 'list', filter, workerId ?? 'EVERYONE'],
    queryFn: ({ pageParam }) => adminCommissionsApi.list(filter, workerId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useWaiveCommission() {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin'] });
  return useMutation({
    mutationFn: adminCommissionsApi.waive,
    onSuccess: refresh,
    onError: (error) => {
      // Paid, waived or sent for a check meanwhile: show it as it is now.
      if (toApiError(error).code === 'COMMISSION_NOT_DUE') refresh();
    },
  });
}
