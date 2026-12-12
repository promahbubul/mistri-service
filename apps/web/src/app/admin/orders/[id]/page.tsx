import type { Metadata } from 'next';

import { AdminOrderDetailPage } from '@/features/admin-orders/components/admin-order-detail';

export const metadata: Metadata = { title: 'অর্ডারের তথ্য' };

export default function AdminOrderPage() {
  return <AdminOrderDetailPage />;
}
