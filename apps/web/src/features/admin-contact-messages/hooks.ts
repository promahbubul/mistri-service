'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';

import { adminContactMessagesApi, type AdminContactMessageFilter } from './api';

export const adminContactMessageQueryKeys = {
  all: ['admin', 'contact-messages'] as const,
  list: (filter: AdminContactMessageFilter) => ['admin', 'contact-messages', filter] as const,
};

/** One filter of "যোগাযোগের বার্তা"; "পরের" loads the next page. */
export function useAdminContactMessages(
  filter: AdminContactMessageFilter,
  pageSize = DEFAULT_PAGE_SIZE,
) {
  return useInfiniteQuery({
    queryKey: [...adminContactMessageQueryKeys.list(filter), pageSize],
    queryFn: ({ pageParam }) => adminContactMessagesApi.list(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useSetContactMessageStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminContactMessagesApi.setStatus,
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: adminContactMessageQueryKeys.all }),
  });
}
