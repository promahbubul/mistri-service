import type { Metadata } from 'next';

import { StoresView } from '@/features/admin-stores/components/stores-view';

export const metadata: Metadata = { title: 'দোকান' };

export default function AdminStoresPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">দোকান</h1>
        <p className="text-muted-foreground">
          নিজের দোকান আর যেসব দোকান থেকে পণ্য এনে বিক্রি করেন। পণ্য যোগ করার সময় দোকান বেছে দিন।
        </p>
      </div>
      <StoresView />
    </section>
  );
}
