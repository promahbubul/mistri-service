'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';

import { adminReviewsApi, type AdminReviewFilter } from './api';

const queryKeys = {
  all: ['admin', 'reviews'] as const,
  list: (filter: AdminReviewFilter) => ['admin', 'reviews', filter] as const,
};

export function useAdminReviews(filter: AdminReviewFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.list(filter), pageSize],
    queryFn: ({ pageParam }) => adminReviewsApi.list(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

/** The worker's rating changes with it, wherever it is shown. */
export function useHideReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminReviewsApi.setHidden,
    onSuccess: () => {
      void queryClient.invalidateQueries({ refetchType: 'none' });
      return queryClient.invalidateQueries({ queryKey: queryKeys.all });
    },
  });
}
