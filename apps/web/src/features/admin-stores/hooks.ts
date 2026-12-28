'use client';

import type { StoreSalesQuery } from '@/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminProductQueryKeys } from '@/features/admin-products/hooks';

import { adminStoresApi } from './api';

export const adminStoreQueryKeys = {
  all: ['admin', 'stores'] as const,
  list: (isActive?: boolean) => ['admin', 'stores', 'list', isActive ?? null] as const,
  sales: (query: StoreSalesQuery) => ['admin', 'stores', 'sales', query] as const,
};

/** Every store, or only the open ones (for choosing a product's store). */
export function useStores(isActive?: boolean) {
  return useQuery({
    queryKey: adminStoreQueryKeys.list(isActive),
    queryFn: () => adminStoresApi.list(isActive),
  });
}

/** Products show the store's name, so both are read again. */
function useReloadStores() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: adminStoreQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: adminProductQueryKeys.all }),
    ]);
}

export function useCreateStore() {
  const reload = useReloadStores();
  return useMutation({ mutationFn: adminStoresApi.create, onSuccess: reload });
}

export function useUpdateStore() {
  const reload = useReloadStores();
  return useMutation({ mutationFn: adminStoresApi.update, onSuccess: reload });
}

export function useDeleteStore() {
  const reload = useReloadStores();
  return useMutation({ mutationFn: adminStoresApi.remove, onSuccess: reload });
}

/** The figures stay on screen while other dates load. Off until the dates are right. */
export function useStoreSales(query: StoreSalesQuery | undefined) {
  return useQuery({
    queryKey: adminStoreQueryKeys.sales(query ?? { from: '', to: '' }),
    queryFn: () => adminStoresApi.sales(query!),
    enabled: query !== undefined,
    placeholderData: keepPreviousData,
  });
}
