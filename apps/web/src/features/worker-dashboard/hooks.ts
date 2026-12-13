'use client';

import {
  WORKER_DASHBOARD_POLL_SECONDS,
  type Availability,
  type MyWorkerProfile,
} from '@mistri/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { myWorkerQueryKey } from '@/features/worker-apply/hooks';

import { workerDashboardApi } from './api';

export const workerDashboardQueryKey = ['workers', 'me', 'dashboard'] as const;

/**
 * Refreshed every 30 s while the page is open and its tab is in front (no sockets on Hostinger,
 * decision 0003). Only asked for once the worker is approved.
 */
export function useWorkerDashboard(approved: boolean) {
  return useQuery({
    queryKey: workerDashboardQueryKey,
    queryFn: workerDashboardApi.get,
    enabled: approved,
    refetchInterval: WORKER_DASHBOARD_POLL_SECONDS * 1000,
  });
}

/** Online/offline switch. Shown at once; put back if the server says no. */
export function useSetAvailability() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: workerDashboardApi.setAvailability,
    onMutate: async (availability: Availability) => {
      await queryClient.cancelQueries({ queryKey: myWorkerQueryKey, exact: true });
      const before = queryClient.getQueryData<MyWorkerProfile>(myWorkerQueryKey);
      if (before) queryClient.setQueryData(myWorkerQueryKey, { ...before, availability });
      return before;
    },
    onError: (_error, _availability, before) => {
      if (before) queryClient.setQueryData(myWorkerQueryKey, before);
    },
    onSuccess: (profile) => queryClient.setQueryData(myWorkerQueryKey, profile),
  });
}
