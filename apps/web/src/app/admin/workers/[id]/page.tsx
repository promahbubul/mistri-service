import type { Metadata } from 'next';

import { AdminWorkerDetailPage } from '@/features/admin-workers/components/admin-worker-detail';

export const metadata: Metadata = { title: 'মিস্ত্রীর তথ্য' };

export default function AdminWorkerPage() {
  return <AdminWorkerDetailPage />;
}
