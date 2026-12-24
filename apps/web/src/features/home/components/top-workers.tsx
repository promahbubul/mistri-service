'use client';

import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { WorkerCard } from '@/features/worker-search/components/worker-card';
import type { WorkerFilters } from '@/features/worker-search/filters';
import { useWorkerList } from '@/features/worker-search/hooks';

import { SectionHeading } from './home-sections';

const COUNT = 3;
const BEST_RATED: WorkerFilters = { onlineOnly: false, sort: 'rating' };

/** The best rated workers. Only an extra on the home page: without any, the section is not there. */
export function TopWorkers() {
  const list = useWorkerList(BEST_RATED, COUNT);
  const workers = list.data?.pages[0]?.data ?? [];

  if (!list.isPending && workers.length === 0) return null;
  return (
    <section className="container-page flex flex-col gap-8 py-16 sm:py-20">
      <SectionHeading
        title="সেরা রেটিংয়ের মিস্ত্রী"
        text="যাচাইকৃত ও অভিজ্ঞ মিস্ত্রীদের তালিকা গ্রাহকের দেওয়া রেটিং।"
        action={
          <Button asChild variant="outline" className="h-11 px-5 text-base">
            <Link href="/workers">সকল মিস্ত্রী দেখুন</Link>
          </Button>
        }
      />
      {list.isPending ? (
        <ul aria-busy className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: COUNT }, (_, i) => (
            <li key={i} className="h-36 animate-pulse rounded-lg bg-muted" />
          ))}
          <li className="sr-only">মিস্ত্রীদের আনা হচ্ছে…</li>
        </ul>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
