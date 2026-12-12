'use client';

import { ADMIN_STATS_POLL_SECONDS } from '@mistri/shared';
import { useQuery } from '@tanstack/react-query';

import { adminDashboardApi } from './api';

/** Refreshed every minute while the page is open and its tab is in front. */
export function useAdminStats() {
  return useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: adminDashboardApi.get,
    refetchInterval: ADMIN_STATS_POLL_SECONDS * 1000,
    // Every admin page changes these numbers: ask again when the admin comes back here.
    staleTime: 0,
  });
}
