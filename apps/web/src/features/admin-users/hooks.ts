'use client';

import { useInfiniteQuery, useMutation } from '@tanstack/react-query';

import { adminUsersApi } from './api';

export function useAdminCustomers(q: string | undefined) {
  return useInfiniteQuery({
    queryKey: ['admin', 'customers', { q }],
    queryFn: ({ pageParam }) => adminUsersApi.customers(q, pageParam),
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
