import type { Metadata } from 'next';

import { PageHeader } from '@/components/layout/page-header';
import { WorkerDashboardView } from '@/features/worker-dashboard/components/worker-dashboard-view';

export const metadata: Metadata = { title: 'আমার ড্যাশবোর্ড' };

export default function WorkerDashboardPage() {
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="আমার ড্যাশবোর্ড" description="আজকের কাজ, আয় আর বকেয়ার হিসাব।" />
      <WorkerDashboardView />
    </section>
  );
}
