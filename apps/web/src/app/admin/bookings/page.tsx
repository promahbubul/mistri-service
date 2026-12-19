import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { AdminBookingsView } from '@/features/admin-bookings/components/admin-bookings-view';

export const metadata: Metadata = { title: 'বুকিং' };

export default function AdminBookingsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold">বুকিং</h1>
          <p className="text-muted-foreground">
            নতুন বুকিংয়ে মিস্ত্রী দিন, গ্রাহকের অভিযোগ ওঠা কাজের নিষ্পত্তি করুন।
          </p>
        </div>
        <Button asChild className="h-11 px-4">
          <Link href="/admin/bookings/new">
            <Plus className="size-4" aria-hidden />
            নতুন বুকিং
          </Link>
        </Button>
      </div>
      <AdminBookingsView />
    </section>
  );
}
