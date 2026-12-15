'use client';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import type { ComplaintStatus } from '@/contracts';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { bookingQueryKeys } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';

import { adminComplaintsApi } from './api';

export const adminComplaintQueryKeys = {
  all: ['admin', 'complaints'] as const,
  list: (status: ComplaintStatus | undefined) =>
    ['admin', 'complaints', 'list', status ?? 'ALL'] as const,
};

/** One filter of the admin's "অভিযোগ"; "পরের" loads the next page. */
export function useAdminComplaints(
  status: ComplaintStatus | undefined,
  pageSize = DEFAULT_PAGE_SIZE,
) {
  return useInfiniteQuery({
    queryKey: [...adminComplaintQueryKeys.list(status), pageSize],
    queryFn: ({ pageParam }) => adminComplaintsApi.list(status, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useUpdateComplaint(bookingId: string | undefined) {
  const queryClient = useQueryClient();
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: adminComplaintQueryKeys.all });
  return useMutation({
    mutationFn: adminComplaintsApi.update,
    onSuccess: refresh,
    onError: (error) => {
      // Another admin was faster, or the booking went into dispute: show both as they are now.
      if (toApiError(error).code !== 'COMPLAINT_STATUS_CONFLICT') return;
      refresh();
      if (bookingId) {
        void queryClient.invalidateQueries({ queryKey: bookingQueryKeys.detail(bookingId) });
      }
    },
  });
}
