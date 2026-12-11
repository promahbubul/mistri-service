import { useLocalSearchParams } from 'expo-router';

import { BookingDetailView } from '@/features/bookings/components/booking-detail-view';

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BookingDetailView id={id} />;
}
