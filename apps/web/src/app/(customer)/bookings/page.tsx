import { CalendarPlus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { CustomerBookings } from '@/features/bookings/components/customer-bookings';

export const metadata: Metadata = { title: 'আমার বুকিং' };

export default function CustomerBookingsPage() {
  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="আমার বুকিং"
        actions={
          <Button asChild variant="action" className="h-10 px-4">
            <Link href="/book">
              <CalendarPlus aria-hidden />
              নতুন বুকিং
            </Link>
          </Button>
        }
      />
      <CustomerBookings />
    </section>
  );
}
