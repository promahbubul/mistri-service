import type { Metadata } from 'next';

import { PageHeader } from '@/components/layout/page-header';
import { AdminCustomersView } from '@/features/admin-users/components/admin-customers-view';

export const metadata: Metadata = { title: 'গ্রাহক' };

export default function AdminCustomersPage() {
  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="গ্রাহক"
        description="সব গ্রাহকের অ্যাকাউন্ট। এখান থেকে নতুন অ্যাকাউন্ট খোলা আর পাসওয়ার্ড রিসেট করা যায়।"
      />
      <AdminCustomersView />
    </section>
  );
}
