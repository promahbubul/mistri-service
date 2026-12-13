import type { Metadata } from 'next';
import { Suspense } from 'react';

import { ReportsView } from '@/features/admin-reports/components/reports-view';

export const metadata: Metadata = { title: 'রিপোর্ট' };

export default function AdminReportsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">রিপোর্ট</h1>
        <p className="text-muted-foreground">হিসাব Excel ফাইলে নামিয়ে রাখুন।</p>
      </div>
      {/* The first dates depend on today, so they are not part of the prebuilt page. */}
      <Suspense
        fallback={<div aria-busy className="h-96 max-w-3xl animate-pulse rounded-xl bg-muted" />}
      >
        <ReportsView />
      </Suspense>
    </section>
  );
}
