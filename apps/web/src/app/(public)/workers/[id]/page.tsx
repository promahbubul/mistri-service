import type { Metadata } from 'next';
import { cacheLife } from 'next/cache';
import { Suspense } from 'react';

import { TitleAtRequestTime } from '@/components/layout/title-at-request-time';
import { WorkerProfilePage } from '@/features/worker-search/components/worker-profile-page';
import { workerMetadata } from '@/features/worker-search/seo';
import { lookUpWorker } from '@/server/public-api';

async function cachedWorker(id: string) {
  'use cache';
  const lookup = await lookUpWorker(id);
  // Ask again soon when the API was down, so the general title does not stay.
  if (lookup.status === 'unavailable') cacheLife('minutes');
  else cacheLife('hours');
  return lookup;
}

export async function generateMetadata({ params }: PageProps<'/workers/[id]'>): Promise<Metadata> {
  return workerMetadata(await cachedWorker((await params).id));
}

/** The server only names the page, for search engines and shared links; the browser loads the rest. */
export default function WorkerPage() {
  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6">
      <WorkerProfilePage />
      <Suspense fallback={null}>
        <TitleAtRequestTime />
      </Suspense>
    </section>
  );
}
