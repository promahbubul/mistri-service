'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import { toApiError } from '@/lib/api-error';

import { adminWorkersApi, type WorkerListFilter } from './api';

export const adminWorkerQueryKeys = {
  all: ['admin', 'workers'] as const,
  lists: ['admin', 'workers', 'list'] as const,
  list: ({ status, group, q }: WorkerListFilter) =>
    ['admin', 'workers', 'list', status ?? 'ALL', group ?? 'ALL', q ?? ''] as const,
  detail: (id: string) => ['admin', 'workers', 'detail', id] as const,
};

/** One filter of the admin's "মিস্ত্রী"; "পরের" loads the next page. */
export function useAdminWorkers(filter: WorkerListFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: [...adminWorkerQueryKeys.list(filter), pageSize],
    queryFn: ({ pageParam }) => adminWorkersApi.list(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useAdminWorker(id: string) {
  return useQuery({
    queryKey: adminWorkerQueryKeys.detail(id),
    queryFn: () => adminWorkersApi.get(id),
  });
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

export function useChangeWorkerStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminWorkersApi.changeStatus,
    onSuccess: (worker) => {
      queryClient.setQueryData(adminWorkerQueryKeys.detail(worker.id), worker);
      void queryClient.invalidateQueries({ queryKey: adminWorkerQueryKeys.lists });
    },
    onError: (error) => {
      // Another admin was faster: show the worker as they are now.
      if (toApiError(error).code === 'CONFLICT') {
        void queryClient.invalidateQueries({ queryKey: adminWorkerQueryKeys.all });
      }
    },
  });
}

export function useCreateAdminWorker() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminWorkersApi.create,
    // The answer can hold a password: do not keep it once the page has it.
    gcTime: 0,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: adminWorkerQueryKeys.lists }),
  });
}

export function useUpdateAdminWorker() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminWorkersApi.update,
    onSuccess: (worker) => {
      queryClient.setQueryData(adminWorkerQueryKeys.detail(worker.id), worker);
      void queryClient.invalidateQueries({ queryKey: adminWorkerQueryKeys.lists });
    },
  });
}
