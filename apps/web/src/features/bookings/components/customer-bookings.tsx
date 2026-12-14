'use client';

import { CalendarX2, History } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';

import { BookingList } from './booking-list';

export function CustomerBookings() {
  return (
    <BookingList
      personOf={(booking) => booking.worker?.name ?? null}
      empty={{
        active: {
          icon: CalendarX2,
          illustration: 'bookings',
          title: 'এখন কোনো চলমান বুকিং নেই',
          description: 'মিস্ত্রী বুক করলে এখানে তার অবস্থা দেখতে পাবেন।',
          action: (
            <Button asChild variant="action">
              <Link href="/book">মিস্ত্রী বুক করুন</Link>
            </Button>
          ),
        },
        past: {
          icon: History,
          illustration: 'bookings',
          title: 'আগের কোনো বুকিং নেই',
          description: 'শেষ হওয়া বা বাতিল হওয়া বুকিং এখানে থাকবে।',
        },
      }}
    />
  );
}
