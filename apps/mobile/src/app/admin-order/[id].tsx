import { useLocalSearchParams } from 'expo-router';

import { AdminOrderDetailView } from '@/features/admin-orders/components/admin-order-detail-view';

export default function AdminOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminOrderDetailView id={id} />;
}
