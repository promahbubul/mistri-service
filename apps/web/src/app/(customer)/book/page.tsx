import type { Metadata } from 'next';
import { Suspense } from 'react';

import { BookingFormPage } from '@/features/bookings/components/booking-form';

export const metadata: Metadata = { title: 'মিস্ত্রী বুক করুন' };

export default function BookPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold">মিস্ত্রী বুক করুন</h1>
      {/* The skill, area or worker to start with come from the URL, which needs a Suspense boundary. */}
      <Suspense>
        <BookingFormPage />
      </Suspense>
    </section>
  );
}
