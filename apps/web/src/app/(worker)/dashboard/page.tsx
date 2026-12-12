import type { Metadata } from 'next';

import { WorkerDashboardView } from '@/features/worker-dashboard/components/worker-dashboard-view';

export const metadata: Metadata = { title: 'আমার ড্যাশবোর্ড' };

export default function WorkerDashboardPage() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">আমার ড্যাশবোর্ড</h1>
      <WorkerDashboardView />
    </section>
  );
}
