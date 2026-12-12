import { CalendarPlus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { CustomerBookings } from '@/features/bookings/components/customer-bookings';

export const metadata: Metadata = { title: 'আমার বুকিং' };

export default function CustomerBookingsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">আমার বুকিং</h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="h-10">
            <Link href="/orders">শপের অর্ডার</Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link href="/complaints">অভিযোগ</Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link href="/workers">মিস্ত্রী খুঁজুন</Link>
          </Button>
          <Button asChild variant="action" className="h-10">
            <Link href="/book">
              <CalendarPlus aria-hidden />
              নতুন বুকিং
            </Link>
          </Button>
        </div>
      </div>
      <CustomerBookings />
    </section>
  );
}
