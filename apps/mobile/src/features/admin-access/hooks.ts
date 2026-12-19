import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminAccessApi } from './api';

const settingsKey = ['admin', 'access', 'settings'] as const;

export function useAccessSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: adminAccessApi.settings });
}

export function useUpdateAccessSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminAccessApi.updateSettings,
    onSuccess: (settings) => {
      queryClient.setQueryData(settingsKey, settings);
      void queryClient.invalidateQueries({ queryKey: ['support-contact'] });
    },
  });
}
