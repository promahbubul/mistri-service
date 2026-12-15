import { useInfiniteQuery } from '@tanstack/react-query';

import { listAuditLogs, type AuditFilter } from './api';

/** One filter of the admin's "অডিট লগ", the next page as it scrolls. */
export function useAuditLogs(filter: AuditFilter) {
  return useInfiniteQuery({
    queryKey: ['admin', 'audit-logs', filter],
    queryFn: ({ pageParam }) => listAuditLogs(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    // Almost everything an admin does adds an entry: read again each time the screen is opened.
    staleTime: 0,
  });
}
