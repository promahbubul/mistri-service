import type { ComplaintStatus } from '@/contracts';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { bookingQueryKeys } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';

import { adminComplaintsApi } from './api';

/** One filter of the admin's "অভিযোগ". */
export function useAdminComplaints(status: ComplaintStatus | undefined) {
  return useInfiniteQuery({
    queryKey: ['admin', 'complaints', 'list', status ?? 'ALL'],
    queryFn: ({ pageParam }) => adminComplaintsApi.list(status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useUpdateComplaint(bookingId: string | undefined) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin'] });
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
