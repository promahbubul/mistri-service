import type { Metadata } from 'next';

import { StaffDetailPage } from '@/features/admin-staff/components/staff-detail';

export const metadata: Metadata = { title: 'স্টাফের তথ্য' };

export default function AdminStaffMemberPage() {
  return <StaffDetailPage />;
}
