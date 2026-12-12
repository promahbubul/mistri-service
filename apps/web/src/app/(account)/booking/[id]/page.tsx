import type { Metadata } from 'next';

import { BookingDetailPage } from '@/features/bookings/components/booking-detail';

export const metadata: Metadata = { title: 'বুকিং' };

export default function BookingPage() {
  return <BookingDetailPage />;
}
