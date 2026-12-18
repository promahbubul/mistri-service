'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';

import { adminSmsApi, type SmsLogFilter } from './api';

export const adminSmsQueryKeys = {
  all: ['admin', 'sms'] as const,
  settings: ['admin', 'sms', 'settings'] as const,
  summary: ['admin', 'sms', 'summary'] as const,
  logs: (filter: SmsLogFilter, pageSize: number) =>
    ['admin', 'sms', 'logs', filter, pageSize] as const,
};

export function useSmsSettings() {
  return useQuery({ queryKey: adminSmsQueryKeys.settings, queryFn: adminSmsApi.settings });
}

export function useSmsSummary() {
  return useQuery({
    queryKey: adminSmsQueryKeys.summary,
    queryFn: adminSmsApi.summary,
    // Every OTP changes it; the balance is read from the gateway.
    staleTime: 0,
  });
}

export function useSmsLogs(filter: SmsLogFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: adminSmsQueryKeys.logs(filter, pageSize),
    queryFn: ({ pageParam }) => adminSmsApi.logs(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    staleTime: 0,
  });
}

export function useUpdateSmsSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSmsApi.updateSettings,
    onSuccess: (settings) => {
      queryClient.setQueryData(adminSmsQueryKeys.settings, settings);
      // On or off, another key: the balance and the state change.
      void queryClient.invalidateQueries({ queryKey: adminSmsQueryKeys.summary });
    },
  });
}

/** A mutation, not a query: each look is audited, so it runs only on a click. */
export function useRevealSmsKey() {
  return useMutation({ mutationFn: adminSmsApi.apiKey });
}

export function useCheckSmsKey() {
  return useMutation({ mutationFn: adminSmsApi.check });
}

export function useSendTestSms() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSmsApi.sendTest,
    // Sent or refused, a log row was written and the balance may have changed.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: adminSmsQueryKeys.all }),
  });
}
