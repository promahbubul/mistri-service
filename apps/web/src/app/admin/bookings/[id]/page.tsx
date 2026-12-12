import type { Metadata } from 'next';

import { AdminBookingDetailPage } from '@/features/admin-bookings/components/admin-booking-detail';

export const metadata: Metadata = { title: 'বুকিংয়ের তথ্য' };

export default function AdminBookingPage() {
  return <AdminBookingDetailPage />;
}
