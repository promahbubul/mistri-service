import { useLocalSearchParams } from 'expo-router';

import { StaffDetailView } from '@/features/admin-staff/components/staff-detail-view';

export default function AdminStaffMemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <StaffDetailView id={id} />;
}
