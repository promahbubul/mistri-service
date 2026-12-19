'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import type { DayRange } from '@/components/data-table/date-range-filter';
import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import { toApiError } from '@/lib/api-error';

import { adminCommissionsApi } from './api';
import type { CommissionFilter } from './filters';

export const adminCommissionQueryKeys = {
  all: ['admin', 'commissions'] as const,
  list: (filter: CommissionFilter, workerId: string | undefined, days: DayRange) =>
    ['admin', 'commissions', 'list', filter, workerId ?? 'EVERYONE', days] as const,
};

/** One filter of the admin's "কমিশন", of everyone or one worker; "পরের" loads the next page. */
export function useAdminCommissions(
  filter: CommissionFilter,
  workerId: string | undefined,
  days: DayRange,
  pageSize = DEFAULT_PAGE_SIZE,
) {
  return useInfiniteQuery({
    queryKey: [...adminCommissionQueryKeys.list(filter, workerId, days), pageSize],
    queryFn: ({ pageParam }) =>
      adminCommissionsApi.list(filter, workerId, days, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useWaiveCommission() {
  const queryClient = useQueryClient();
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: adminCommissionQueryKeys.all });
  return useMutation({
    mutationFn: adminCommissionsApi.waive,
    onSuccess: refresh,
    onError: (error) => {
      // Paid, waived or sent for a check meanwhile: show it as it is now.
      if (toApiError(error).code === 'COMMISSION_NOT_DUE') refresh();
    },
  });
}
