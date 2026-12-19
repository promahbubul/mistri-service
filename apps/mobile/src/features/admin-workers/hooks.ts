import type { AdminWorker } from '@/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { toApiError } from '@/lib/api-error';

import { adminWorkersApi, type WorkerListFilter } from './api';

const queryKeys = {
  all: ['admin', 'workers'] as const,
  list: ({ status, q }: WorkerListFilter) =>
    ['admin', 'workers', 'list', status ?? 'ALL', q ?? ''] as const,
  detail: (id: string) => ['admin', 'workers', 'detail', id] as const,
};

/** One filter of the admin's "মিস্ত্রী", the next page as it scrolls. */
export function useAdminWorkers(filter: WorkerListFilter) {
  return useInfiniteQuery({
    queryKey: queryKeys.list(filter),
    queryFn: ({ pageParam }) => adminWorkersApi.list(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useAdminWorker(id: string) {
  return useQuery({ queryKey: queryKeys.detail(id), queryFn: () => adminWorkersApi.get(id) });
}

/**
 * A mutation although it only reads: a query would be refetched on its own (each call is an audit
 * log entry saying the admin looked) and would keep the NID in the cache.
 */
export function useViewNid() {
  return useMutation({ mutationFn: adminWorkersApi.nid, gcTime: 0 });
}

export function useViewCertificate() {
  return useMutation({ mutationFn: adminWorkersApi.certificate, gcTime: 0 });
}

export const useChangeWorkerStatus = () => useWorkerMutation(adminWorkersApi.changeStatus);
export const useUpdateWorker = () => useWorkerMutation(adminWorkersApi.update);

function useWorkerMutation<T>(mutationFn: (input: T) => Promise<AdminWorker>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (worker) => {
      queryClient.setQueryData(queryKeys.detail(worker.id), worker);
      // The lists and the dashboard numbers ("নতুন মিস্ত্রীর আবেদন").
      void queryClient.invalidateQueries({
        queryKey: ['admin'],
        predicate: (query) => query.queryKey[2] !== 'detail',
      });
    },
    onError: (error) => {
      // Another admin was faster: show the worker as they are now.
      if (toApiError(error).code === 'CONFLICT') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.all });
      }
    },
  });
}
