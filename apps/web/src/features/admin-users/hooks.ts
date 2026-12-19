'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';

import { adminUsersApi, type AdminCustomerFilter } from './api';

const detailKey = (id: string) => ['admin', 'customers', 'detail', id] as const;

export function useAdminCustomer(id: string) {
  return useQuery({ queryKey: detailKey(id), queryFn: () => adminUsersApi.customer(id) });
}

export function useAdminCustomers(filter: AdminCustomerFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: ['admin', 'customers', 'list', filter, pageSize],
    queryFn: ({ pageParam }) => adminUsersApi.customers(filter, pageParam, pageSize),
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

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminUsersApi.createCustomer,
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'customers'] }),
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminUsersApi.updateCustomer,
    onSuccess: (customer) => {
      queryClient.setQueryData(detailKey(customer.id), customer);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'customers', 'list'] });
    },
  });
}
