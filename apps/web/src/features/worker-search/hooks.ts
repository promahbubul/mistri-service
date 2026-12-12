'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { catalogApi, workersApi } from './api';
import type { WorkerFilters } from './filters';

/** Skills and areas change rarely (admins edit them), so they stay fresh for an hour. */
const CATALOG_STALE_MS = 60 * 60 * 1000;

export const searchQueryKeys = {
  skills: ['catalog', 'skills'] as const,
  areas: ['catalog', 'areas'] as const,
  workers: (filters: WorkerFilters, limit?: number) => ['workers', 'list', filters, limit] as const,
  worker: (id: string) => ['workers', 'detail', id] as const,
  reviews: (id: string) => ['workers', 'detail', id, 'reviews'] as const,
};

export function useSkills() {
  return useQuery({
    queryKey: searchQueryKeys.skills,
    queryFn: catalogApi.skills,
    staleTime: CATALOG_STALE_MS,
  });
}

export function useAreas() {
  return useQuery({
    queryKey: searchQueryKeys.areas,
    queryFn: catalogApi.areas,
    staleTime: CATALOG_STALE_MS,
  });
}

/** One page at a time (cursor); "আরও দেখুন" loads the next. */
export function useWorkerList(filters: WorkerFilters, limit?: number) {
  return useInfiniteQuery({
    queryKey: searchQueryKeys.workers(filters, limit),
    queryFn: ({ pageParam }) => workersApi.list(filters, pageParam, limit),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useWorkerProfile(id: string) {
  return useQuery({ queryKey: searchQueryKeys.worker(id), queryFn: () => workersApi.get(id) });
}

export function useWorkerReviews(id: string) {
  return useInfiniteQuery({
    queryKey: searchQueryKeys.reviews(id),
    queryFn: ({ pageParam }) => workersApi.reviews(id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}
