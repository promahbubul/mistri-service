'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminCommissionQueryKeys } from '@/features/admin-commissions/hooks';

import { adminSettingsApi } from './api';

const commissionSettingsQueryKey = ['admin', 'settings', 'commission'] as const;

export function useCommissionSettings() {
  return useQuery({
    queryKey: commissionSettingsQueryKey,
    queryFn: adminSettingsApi.commission,
  });
}

export function useUpdateCommissionSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSettingsApi.updateCommission,
    onSuccess: (settings) => {
      queryClient.setQueryData(commissionSettingsQueryKey, settings);
      // New limits change which workers are overdue.
      void queryClient.invalidateQueries({ queryKey: adminCommissionQueryKeys.all });
    },
  });
}
