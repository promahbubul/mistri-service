import { useLocalSearchParams } from 'expo-router';

import { AdminCustomerDetailView } from '@/features/admin-users/components/admin-customer-detail-view';

export default function AdminCustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminCustomerDetailView id={id} />;
}
