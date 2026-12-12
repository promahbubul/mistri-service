import type { Metadata } from 'next';

import { BecomeWorkerView } from '@/features/worker-apply/components/become-worker-view';

export const metadata: Metadata = { title: 'মিস্ত্রী হিসেবে যোগ দিন' };

export default function BecomeWorkerPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">মিস্ত্রী হিসেবে যোগ দিন</h1>
      <BecomeWorkerView />
    </section>
  );
}
