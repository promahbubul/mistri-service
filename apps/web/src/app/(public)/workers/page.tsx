import type { Metadata } from 'next';
import { Suspense } from 'react';

import { WorkerList } from '@/features/worker-search/components/worker-list';

export const metadata: Metadata = {
  title: 'মিস্ত্রী খুঁজুন',
  description: 'ফুলবাড়িয়ায় NID দিয়ে যাচাই করা ইলেকট্রিশিয়ান, প্লাম্বার, রাজমিস্ত্রী আর আরও অনেক মিস্ত্রী।',
};

export default function WorkersPage() {
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">মিস্ত্রী খুঁজুন</h1>
      {/* The filters are read from the URL, which needs a Suspense boundary. */}
      <Suspense>
        <WorkerList />
      </Suspense>
    </section>
  );
}
