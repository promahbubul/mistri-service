import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminSmsApi } from './api';

const queryKeys = {
  settings: ['admin', 'sms', 'settings'] as const,
  summary: ['admin', 'sms', 'summary'] as const,
};

export function useSmsSettings() {
  return useQuery({ queryKey: queryKeys.settings, queryFn: adminSmsApi.settings });
}

export function useSmsSummary() {
  return useQuery({
    queryKey: queryKeys.summary,
    queryFn: adminSmsApi.summary,
    // Every OTP changes it; the balance is read from the gateway.
    staleTime: 0,
  });
}

export function useUpdateSmsSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSmsApi.updateSettings,
    // The body may hold the API key: do not keep it.
    gcTime: 0,
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKeys.settings, settings);
      // On or off, another key: the balance and the state change.
      void queryClient.invalidateQueries({ queryKey: queryKeys.summary });
    },
  });
}

/** A mutation, not a query: each look is audited, so it runs only on a press. */
export function useRevealSmsKey() {
  return useMutation({ mutationFn: adminSmsApi.apiKey, gcTime: 0 });
}

export function useCheckSmsKey() {
  return useMutation({ mutationFn: adminSmsApi.check, gcTime: 0 });
}

export function useSendTestSms() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSmsApi.sendTest,
    // Sent or refused, the balance may have changed.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.summary }),
  });
}
