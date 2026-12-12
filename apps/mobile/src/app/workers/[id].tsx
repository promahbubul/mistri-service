import { useLocalSearchParams } from 'expo-router';

import { WorkerProfileView } from '@/features/worker-search/components/worker-profile-view';

export default function WorkerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WorkerProfileView id={id} />;
}
