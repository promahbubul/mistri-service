'use client';

import { useInfiniteQuery } from '@tanstack/react-query';

import { listAuditLogs, type AuditFilter } from './api';

/** One filter of the admin's "অডিট লগ"; "আরও দেখুন" loads the next page. */
export function useAuditLogs(filter: AuditFilter, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['admin', 'audit-logs', filter],
    queryFn: ({ pageParam }) => listAuditLogs(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    enabled,
    // Almost everything an admin does adds an entry: read again each time the page is opened.
    staleTime: 0,
  });
}
