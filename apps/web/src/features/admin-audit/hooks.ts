'use client';

import { useInfiniteQuery } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';

import { listAuditLogs, type AuditFilter } from './api';

/** One filter of the admin's "অডিট লগ"; "পরের" loads the next page. */
export function useAuditLogs(filter: AuditFilter, enabled: boolean, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: ['admin', 'audit-logs', filter, pageSize],
    queryFn: ({ pageParam }) => listAuditLogs(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    enabled,
    // Almost everything an admin does adds an entry: read again each time the page is opened.
    staleTime: 0,
  });
}
