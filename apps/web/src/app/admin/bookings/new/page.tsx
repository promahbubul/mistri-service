import type { Metadata } from 'next';
import { Suspense } from 'react';

import { NewBookingView } from '@/features/admin-bookings/components/new-booking-view';

export const metadata: Metadata = { title: 'নতুন বুকিং' };

export default function NewBookingPage() {
  return (
    // The customer comes from the URL, which needs a Suspense boundary.
    <Suspense>
      <NewBookingView />
    </Suspense>
  );
}
