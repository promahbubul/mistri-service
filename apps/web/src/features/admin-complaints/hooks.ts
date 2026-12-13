'use client';

import type { ComplaintStatus } from '@mistri/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { bookingQueryKeys } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';

import { adminComplaintsApi } from './api';

export const adminComplaintQueryKeys = {
  all: ['admin', 'complaints'] as const,
  list: (status: ComplaintStatus | undefined) =>
    ['admin', 'complaints', 'list', status ?? 'ALL'] as const,
};

/** One filter of the admin's "অভিযোগ"; "আরও দেখুন" loads the next page. */
export function useAdminComplaints(status: ComplaintStatus | undefined) {
  return useInfiniteQuery({
    queryKey: adminComplaintQueryKeys.list(status),
    queryFn: ({ pageParam }) => adminComplaintsApi.list(status, pageParam),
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
