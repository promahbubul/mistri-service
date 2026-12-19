import { useLocalSearchParams } from 'expo-router';

import { AdminWorkerEditView } from '@/features/admin-workers/components/admin-worker-edit-view';

export default function AdminWorkerEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminWorkerEditView id={id} />;
}
