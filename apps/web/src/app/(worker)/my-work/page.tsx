import type { Metadata } from 'next';

import { MyWorkView } from '@/features/worker-profile/components/my-work-view';

export const metadata: Metadata = { title: 'আমার দক্ষতা ও কাজের ছবি' };

export default function MyWorkPage() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">আমার দক্ষতা ও কাজের ছবি</h1>
      <MyWorkView />
    </section>
  );
}
