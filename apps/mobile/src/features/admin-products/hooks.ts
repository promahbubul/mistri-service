import type { AdminProduct } from '@/contracts';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { toApiError } from '@/lib/api-error';

import { adminProductsApi, type AdminProductFilter } from './api';

const LISTS = ['admin', 'products'] as const;

/** The admin's products, the next page as it scrolls. */
export function useAdminProducts(filter: AdminProductFilter) {
  return useInfiniteQuery({
    queryKey: [...LISTS, filter],
    queryFn: ({ pageParam }) => adminProductsApi.list(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

/** The api has no GET for one product: the edit screen takes it from a list already loaded. */
export function useCachedAdminProduct(id: string): AdminProduct | undefined {
  const queryClient = useQueryClient();
  for (const [, data] of queryClient.getQueriesData<InfiniteData<{ data: AdminProduct[] }>>({
    queryKey: LISTS,
  })) {
    const found = data?.pages.flatMap((page) => page.data).find((product) => product.id === id);
    if (found) return found;
  }
  return undefined;
}

/** The shop shows the same products, so both are read again. */
function useReloadProducts() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: LISTS }),
      queryClient.invalidateQueries({ queryKey: ['shop'] }),
    ]);
}

export function useCreateProduct() {
  const reload = useReloadProducts();
  return useMutation({ mutationFn: adminProductsApi.create, onSuccess: reload });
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
