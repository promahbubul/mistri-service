import type { Metadata } from 'next';

import { CatalogView } from '@/features/admin-catalog/components/catalog-view';

export const metadata: Metadata = { title: 'বিভাগ ও এলাকা' };

export default function AdminCatalogPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">বিভাগ ও এলাকা</h1>
        <p className="text-muted-foreground">
          মিস্ত্রী খোঁজা, বুকিং আর শপে যে কাজের বিভাগ ও এলাকা দেখা যায়।
        </p>
      </div>
      <CatalogView />
    </section>
  );
}
