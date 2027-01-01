import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { adminContactMessagesApi, type ContactMessageFilter } from './api';

const ROOT = ['admin', 'contact-messages'] as const;

/** One filter of the staff's "যোগাযোগের বার্তা". */
export function useAdminContactMessages(filter: ContactMessageFilter) {
  return useInfiniteQuery({
    queryKey: [...ROOT, 'list', filter.status ?? 'ALL', filter.topic ?? 'ALL'],
    queryFn: ({ pageParam }) => adminContactMessagesApi.list(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useSetContactMessageStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminContactMessagesApi.setStatus,
    // The message moves between filters, so every list is stale, also after a failure.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ROOT }),
  });
}
