import type { Metadata } from 'next';
import { Suspense } from 'react';

import { StoreSalesView } from '@/features/admin-stores/components/store-sales-view';

export const metadata: Metadata = { title: 'বিক্রি ও লাভ' };

export default function AdminStoreSalesPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">বিক্রি ও লাভ</h1>
        <p className="text-muted-foreground">
          ডেলিভারি হওয়া অর্ডারে কোন দোকানের কোন পণ্য কত বিক্রি হলো, লাভ কত, আর কোন দোকানকে কত দিতে হবে।
        </p>
      </div>
      {/* The first dates depend on today, so they are not part of the prebuilt page. */}
      <Suspense fallback={<div aria-busy className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <StoreSalesView />
      </Suspense>
    </section>
  );
}
