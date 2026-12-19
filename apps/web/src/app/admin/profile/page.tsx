import type { Metadata } from 'next';

import { PageHeader } from '@/components/layout/page-header';
import { StaffProfile } from '@/features/profile/components/staff-profile';

export const metadata: Metadata = { title: 'আমার প্রোফাইল' };

export default function AdminProfilePage() {
  return (
    <section className="flex flex-col gap-4">
      <PageHeader title="আমার প্রোফাইল" description="নিজের নাম, ছবি আর পাসওয়ার্ড বদলান।" />
      <StaffProfile />
    </section>
  );
}
