import type { Metadata } from 'next';

import { AdminCommissionsView } from '@/features/admin-commissions/components/admin-commissions-view';

export const metadata: Metadata = { title: 'কমিশন' };

export default function AdminCommissionsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">কমিশন</h1>
        <p className="text-muted-foreground">সব মিস্ত্রীর কমিশনের হিসাব। দরকারে বকেয়া মওকুফ করুন।</p>
      </div>
      <AdminCommissionsView />
    </section>
  );
}
