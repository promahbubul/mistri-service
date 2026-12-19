import type { Metadata } from 'next';

import { CustomerDetailPage } from '@/features/admin-users/components/customer-detail';

export const metadata: Metadata = { title: 'গ্রাহকের তথ্য' };

export default function AdminCustomerPage() {
  return <CustomerDetailPage />;
}
