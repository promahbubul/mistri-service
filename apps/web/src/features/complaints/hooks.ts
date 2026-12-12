'use client';

import type { ComplaintStatus } from '@mistri/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { toApiError } from '@/lib/api-error';

import { complaintsApi } from './api';

export const complaintQueryKeys = {
  all: ['complaints'] as const,
  list: (status: ComplaintStatus | undefined) => ['complaints', status ?? 'ALL'] as const,
};

/** "আমার অভিযোগ"; "আরও দেখুন" loads the next page. */
export function useComplaints(status: ComplaintStatus | undefined) {
  return useInfiniteQuery({
    queryKey: complaintQueryKeys.list(status),
    queryFn: ({ pageParam }) => complaintsApi.list(status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useCreateComplaint() {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: complaintQueryKeys.all });
  return useMutation({
    mutationFn: complaintsApi.create,
    onSuccess: refresh,
    onError: (error) => {
      // The list must show the complaint that is already open.
      if (toApiError(error).code === 'COMPLAINT_ALREADY_OPEN') refresh();
    },
  });
}
