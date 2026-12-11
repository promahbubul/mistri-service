import type { Metadata } from 'next';

import { PagePlaceholder } from '@/components/layout/page-placeholder';

export const metadata: Metadata = { title: 'আমার বুকিং' };

export default function CustomerBookingsPage() {
  return (
    <PagePlaceholder title="আমার বুকিং" description="গ্রাহকের চলমান আর আগের বুকিং এখানে দেখা যাবে।" />
  );
}
