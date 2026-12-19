import type { Metadata } from 'next';

import { NewWorkerView } from '@/features/admin-workers/components/new-worker-view';

export const metadata: Metadata = { title: 'নতুন মিস্ত্রী' };

export default function NewWorkerPage() {
  return <NewWorkerView />;
}
