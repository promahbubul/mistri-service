'use client';

import { SearchX } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api-error';

import { filtersFromSearch, searchFromFilters, type WorkerFilters } from '../filters';
import { useAreas, useSkills, useWorkerList } from '../hooks';

import { WorkerCard } from './worker-card';
import { WorkerFiltersBar } from './worker-filters';

/** Filters on top (kept in the URL), the matching workers below, twelve at a time. */
export function WorkerList() {
  const router = useRouter();
  const pathname = usePathname();
  const filters = filtersFromSearch(useSearchParams());
  const skills = useSkills();
  const areas = useAreas();
  const list = useWorkerList(filters);
  const workers = list.data?.pages.flatMap((page) => page.data) ?? [];

  const update = (change: Partial<WorkerFilters>) =>
    router.replace(`${pathname}${searchFromFilters({ ...filters, ...change })}`, { scroll: false });

  return (
    <div className="flex flex-col gap-5">
      <WorkerFiltersBar
        filters={filters}
        skills={skills.data ?? []}
        areas={areas.data ?? []}
        onChange={update}
      />

      {list.isPending ? (
        <ul aria-busy className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="h-32 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">মিস্ত্রী খোঁজা হচ্ছে…</li>
        </ul>
      ) : list.isError && workers.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : workers.length === 0 ? (
        <EmptyState
          icon={SearchX}
          illustration="results"
          title="এই খোঁজে কোনো মিস্ত্রী পাওয়া যায়নি"
          description="অন্য এলাকা বা বিভাগ বেছে দেখুন, অথবা 'শুধু অনলাইন' বন্ধ করুন।"
          action={
            <Button variant="action" onClick={() => router.replace(pathname, { scroll: false })}>
              সব ফিল্টার মুছুন
            </Button>
          }
        />
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {workers.map((worker) => (
              <li key={worker.id}>
                <WorkerCard worker={worker} />
              </li>
            ))}
          </ul>
          {list.isFetchNextPageError ? (
            <ErrorState onRetry={() => void list.fetchNextPage()} />
          ) : list.hasNextPage ? (
            <Button
              variant="outline"
              size="lg"
              className="h-11 self-center px-6"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও মিস্ত্রী দেখুন'}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}
