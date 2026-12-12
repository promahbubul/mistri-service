import type { Metadata } from 'next';

import { AdminProductsView } from '@/features/admin-products/components/admin-products-view';

export const metadata: Metadata = { title: 'পণ্য' };

export default function AdminProductsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">পণ্য</h1>
        <p className="text-muted-foreground">
          শপের পণ্য যোগ করুন, দাম আর স্টক বদলান। যেটা আর বেচবেন না সেটা বন্ধ করে দিন।
        </p>
      </div>
      <AdminProductsView />
    </section>
  );
}
