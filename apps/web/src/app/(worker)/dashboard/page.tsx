import type { Metadata } from 'next';

import { PagePlaceholder } from '@/components/layout/page-placeholder';

export const metadata: Metadata = { title: 'আমার ড্যাশবোর্ড' };

export default function WorkerDashboardPage() {
  return (
    <PagePlaceholder
      title="আমার ড্যাশবোর্ড"
      description="মিস্ত্রীর নতুন বুকিং, সম্পন্ন কাজ, আয় আর কমিশন বকেয়া এখানে দেখা যাবে।"
    />
  );
}
