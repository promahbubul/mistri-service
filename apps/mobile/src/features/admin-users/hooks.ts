import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminUsersApi } from './api';

const customersKey = ['admin', 'customers'] as const;
const customerKey = (id: string) => ['admin', 'customer', id] as const;

export function useAdminCustomers(q: string | undefined) {
  return useInfiniteQuery({
    queryKey: [...customersKey, q ?? ''],
    queryFn: ({ pageParam }) => adminUsersApi.customers(q, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useAdminCustomer(id: string) {
  return useQuery({ queryKey: customerKey(id), queryFn: () => adminUsersApi.customer(id) });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminUsersApi.updateCustomer,
    onSuccess: (customer) => {
      queryClient.setQueryData(customerKey(customer.id), customer);
      void queryClient.invalidateQueries({ queryKey: customersKey });
    },
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: adminUsersApi.resetPassword,
    // The answer is a password: do not keep it once the screen has it.
    gcTime: 0,
  });
}
