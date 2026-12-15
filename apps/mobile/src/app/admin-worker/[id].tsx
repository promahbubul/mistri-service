import { useLocalSearchParams } from 'expo-router';

import { AdminWorkerDetailView } from '@/features/admin-workers/components/admin-worker-detail-view';

export default function AdminWorkerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminWorkerDetailView id={id} />;
}
