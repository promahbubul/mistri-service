import { useLocalSearchParams } from 'expo-router';

import { OrderDetailView } from '@/features/shop/components/order-detail-view';

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OrderDetailView id={id} />;
}
