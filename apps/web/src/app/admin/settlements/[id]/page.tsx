import type { Metadata } from 'next';

import { SettlementDetailPage } from '@/features/admin-settlements/components/settlement-detail';

export const metadata: Metadata = { title: 'পরিশোধ যাচাই' };

export default function AdminSettlementPage() {
  return <SettlementDetailPage />;
}
