'use client';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { bookingQueryKeys } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';

import { adminComplaintsApi, type AdminComplaintFilter } from './api';

export const adminComplaintQueryKeys = {
  all: ['admin', 'complaints'] as const,
  list: (filter: AdminComplaintFilter) => ['admin', 'complaints', 'list', filter] as const,
  detail: (id: string) => ['admin', 'complaints', 'detail', id] as const,
};

/** One filter of the admin's "অভিযোগ"; "পরের" loads the next page. */
export function useAdminComplaints(filter: AdminComplaintFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: [...adminComplaintQueryKeys.list(filter), pageSize],
    queryFn: ({ pageParam }) => adminComplaintsApi.list(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useAdminComplaint(id: string) {
  return useQuery({
    queryKey: adminComplaintQueryKeys.detail(id),
    queryFn: () => adminComplaintsApi.get(id),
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
