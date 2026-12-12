import type { Metadata } from 'next';

import { AdminOrdersView } from '@/features/admin-orders/components/admin-orders-view';

export const metadata: Metadata = { title: 'অর্ডার' };

export default function AdminOrdersPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">অর্ডার</h1>
        <p className="text-muted-foreground">
          শপের অর্ডার নিশ্চিত করুন, টাকা যাচাই করুন, জিনিস পৌঁছে দিন।
        </p>
      </div>
      <AdminOrdersView />
    </section>
  );
}
