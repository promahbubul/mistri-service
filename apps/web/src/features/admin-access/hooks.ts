'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';

import { adminAccessApi, type AccessBlockFilter } from './api';

export const adminAccessQueryKeys = {
  settings: ['admin', 'access', 'settings'] as const,
  blocks: ['admin', 'access', 'blocks'] as const,
};

export function useAccessSettings() {
  return useQuery({ queryKey: adminAccessQueryKeys.settings, queryFn: adminAccessApi.settings });
}

export function useUpdateAccessSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminAccessApi.updateSettings,
    onSuccess: (settings) => {
      queryClient.setQueryData(adminAccessQueryKeys.settings, settings);
      void queryClient.invalidateQueries({ queryKey: ['support-contact'] });
    },
  });
}

export function useAccessBlocks(filter: AccessBlockFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: [...adminAccessQueryKeys.blocks, filter, pageSize],
    queryFn: ({ pageParam }) => adminAccessApi.blocks(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    // Automatic blocks appear at any time.
    staleTime: 0,
  });
}

function useBlocksMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminAccessQueryKeys.blocks }),
  });
}

export const useCreateAccessBlock = () => useBlocksMutation(adminAccessApi.createBlock);
export const useRemoveAccessBlock = () => useBlocksMutation(adminAccessApi.removeBlock);
