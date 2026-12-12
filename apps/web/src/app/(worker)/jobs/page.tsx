import type { Metadata } from 'next';

import { WorkerJobs } from '@/features/bookings/components/worker-jobs';

export const metadata: Metadata = { title: 'আমার কাজ' };

export default function WorkerJobsPage() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">আমার কাজ</h1>
      <WorkerJobs />
    </section>
  );
}
