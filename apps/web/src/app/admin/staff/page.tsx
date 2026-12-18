import type { Metadata } from 'next';

import { PageHeader } from '@/components/layout/page-header';
import { StaffView } from '@/features/admin-staff/components/staff-view';

export const metadata: Metadata = { title: 'স্টাফ' };

export default function AdminStaffPage() {
  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="স্টাফ"
        description="কে অ্যাডমিন প্যানেল চালাবেন: অ্যাডমিন সব পারেন, ম্যানেজার রোজকার কাজ।"
      />
      <StaffView />
    </section>
  );
}
