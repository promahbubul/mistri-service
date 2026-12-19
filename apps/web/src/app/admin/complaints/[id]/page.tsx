import type { Metadata } from 'next';

import { AdminComplaintDetailPage } from '@/features/admin-complaints/components/admin-complaint-detail';

export const metadata: Metadata = { title: 'অভিযোগ' };

export default function AdminComplaintPage() {
  return <AdminComplaintDetailPage />;
}
