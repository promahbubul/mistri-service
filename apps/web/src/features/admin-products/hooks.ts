'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import { shopQueryKeys } from '@/features/shop/hooks';
import { toApiError } from '@/lib/api-error';

import { adminProductsApi, type AdminProductFilter } from './api';

export const adminProductQueryKeys = {
  all: ['admin', 'products'] as const,
  list: (filter: AdminProductFilter) => ['admin', 'products', filter] as const,
};

/** The admin's products; "পরের" loads the next page. */
export function useAdminProducts(filter: AdminProductFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: [...adminProductQueryKeys.list(filter), pageSize],
    queryFn: ({ pageParam }) => adminProductsApi.list(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

/** The shop shows the same products, so both are read again. */
function useReloadProducts() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: adminProductQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: shopQueryKeys.all }),
    ]);
}

export function useCreateProduct() {
  const reload = useReloadProducts();
  return useMutation({ mutationFn: adminProductsApi.create, onSuccess: reload });
}

export function useDeleteProduct() {
  const reload = useReloadProducts();
  return useMutation({ mutationFn: adminProductsApi.remove, onSuccess: reload });
}

/** Stays pending until the list is fresh, so a switch does not jump back for a moment. */
export function useUpdateProduct() {
  const reload = useReloadProducts();
  return useMutation({
    mutationFn: adminProductsApi.update,
    onSuccess: reload,
    onError: (error) => {
      if (toApiError(error).code === 'PRODUCT_NOT_FOUND') void reload();
    },
  });
}
