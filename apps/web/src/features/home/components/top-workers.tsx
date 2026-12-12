'use client';

import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { WorkerCard } from '@/features/worker-search/components/worker-card';
import type { WorkerFilters } from '@/features/worker-search/filters';
import { useWorkerList } from '@/features/worker-search/hooks';

const COUNT = 3;
const BEST_RATED: WorkerFilters = { onlineOnly: false, sort: 'rating' };

/** The best rated workers. Only an extra on the home page: without any, the section is not there. */
export function TopWorkers() {
  const list = useWorkerList(BEST_RATED, COUNT);
  const workers = list.data?.pages[0]?.data ?? [];

  if (!list.isPending && workers.length === 0) return null;
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">সেরা রেটিংয়ের মিস্ত্রী</h2>
        <Button asChild variant="link" className="h-11 px-0">
          <Link href="/workers">সবাইকে দেখুন</Link>
        </Button>
      </div>
      {list.isPending ? (
        <ul aria-busy className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: COUNT }, (_, i) => (
            <li key={i} className="h-32 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">মিস্ত্রীদের আনা হচ্ছে…</li>
        </ul>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {workers.map((worker) => (
            <li key={worker.id}>
              <WorkerCard worker={worker} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
