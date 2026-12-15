'use client';

import { useInfiniteQuery, useMutation } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';

import { adminUsersApi } from './api';

export function useAdminCustomers(q: string | undefined, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: ['admin', 'customers', { q }, pageSize],
    queryFn: ({ pageParam }) => adminUsersApi.customers(q, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: adminUsersApi.resetPassword,
    // The answer is a password: do not keep it once the page has it.
    gcTime: 0,
  });
}
