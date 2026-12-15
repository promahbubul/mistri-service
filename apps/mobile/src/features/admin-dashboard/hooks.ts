import { ADMIN_STATS_POLL_SECONDS } from '@/contracts';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import { adminQueryKeys } from '@/features/admin-bookings/hooks';

import { adminDashboardApi } from './api';

/** Refreshed every minute while the dashboard is on screen and the app is in front. */
export function useAdminStats() {
  const focused = useIsFocused();
  return useQuery({
    queryKey: adminQueryKeys.stats,
    queryFn: adminDashboardApi.get,
    refetchInterval: focused ? ADMIN_STATS_POLL_SECONDS * 1000 : false,
    refetchIntervalInBackground: false,
    // Every admin screen changes these numbers: ask again when the admin comes back here.
    staleTime: 0,
  });
}
