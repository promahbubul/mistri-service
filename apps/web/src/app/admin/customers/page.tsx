import type { Metadata } from 'next';

import { PageHeader } from '@/components/layout/page-header';
import { AdminCustomersView } from '@/features/admin-users/components/admin-customers-view';

export const metadata: Metadata = { title: 'গ্রাহক' };

export default function AdminCustomersPage() {
  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="গ্রাহক"
        description="সব গ্রাহকের অ্যাকাউন্ট। পাসওয়ার্ড ভুলে গেলে এখান থেকে রিসেট করুন।"
      />
      <AdminCustomersView />
    </section>
  );
}
