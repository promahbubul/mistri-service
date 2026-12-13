import type { Metadata } from 'next';

import { CustomerOverview } from '@/features/customer-overview/components/customer-overview';

export const metadata: Metadata = { title: 'ড্যাশবোর্ড' };

export default function CustomerOverviewPage() {
  return <CustomerOverview />;
}
