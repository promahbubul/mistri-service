import {
  WORKER_DASHBOARD_POLL_SECONDS,
  type Availability,
  type MyWorkerProfile,
  type WorkerDashboard,
} from '@mistri/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import { workerApi } from './api';

export const workerQueryKeys = {
  me: ['workers', 'me'] as const,
  dashboard: ['workers', 'me', 'dashboard'] as const,
};

export function useMyWorkerProfile() {
  return useQuery({ queryKey: workerQueryKeys.me, queryFn: workerApi.me });
}

/**
 * Refreshed every 30 s while the dashboard is on screen and the app is in front (no sockets on
 * Hostinger, decision 0003). Only asked for once the worker is approved.
 */
export function useWorkerDashboard(approved: boolean) {
  const focused = useIsFocused();
  return useQuery({
    queryKey: workerQueryKeys.dashboard,
    queryFn: workerApi.dashboard,
    enabled: approved,
    refetchInterval: focused ? WORKER_DASHBOARD_POLL_SECONDS * 1000 : false,
    refetchIntervalInBackground: false,
  });
}

/** Online/offline switch. Shown at once; put back if the server says no. */
export function useSetAvailability() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: workerApi.setAvailability,
    onMutate: async (availability: Availability) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: workerQueryKeys.me, exact: true }),
        queryClient.cancelQueries({ queryKey: workerQueryKeys.dashboard }),
      ]);
      const before = {
        me: queryClient.getQueryData<MyWorkerProfile>(workerQueryKeys.me),
        dashboard: queryClient.getQueryData<WorkerDashboard>(workerQueryKeys.dashboard),
      };
      if (before.me) queryClient.setQueryData(workerQueryKeys.me, { ...before.me, availability });
      if (before.dashboard) {
        queryClient.setQueryData(workerQueryKeys.dashboard, { ...before.dashboard, availability });
      }
      return before;
    },
    onError: (_error, _availability, before) => {
      if (before?.me) queryClient.setQueryData(workerQueryKeys.me, before.me);
      if (before?.dashboard) queryClient.setQueryData(workerQueryKeys.dashboard, before.dashboard);
    },
    onSuccess: (profile) => queryClient.setQueryData(workerQueryKeys.me, profile),
    onSettled: () => queryClient.invalidateQueries({ queryKey: workerQueryKeys.dashboard }),
  });
}
