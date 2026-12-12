import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { OrderList } from '@/features/shop/components/order-list';

export const metadata: Metadata = { title: 'আমার অর্ডার' };

export default function OrdersPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">আমার অর্ডার</h1>
        <Button asChild variant="outline" className="h-11 bg-card px-4">
          <Link href="/shop">শপ</Link>
        </Button>
      </div>
      <OrderList />
    </section>
  );
}
