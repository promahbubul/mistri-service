import type { Metadata } from 'next';

import { OrderDetailPage } from '@/features/shop/components/order-detail';

export const metadata: Metadata = { title: 'অর্ডার' };

export default function OrderPage() {
  return <OrderDetailPage />;
}
