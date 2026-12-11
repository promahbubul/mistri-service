import type { Metadata } from 'next';

import { PagePlaceholder } from '@/components/layout/page-placeholder';

export const metadata: Metadata = { title: 'মিস্ত্রী হিসেবে আবেদন' };

export default function BecomeWorkerPage() {
  return (
    <PagePlaceholder
      title="মিস্ত্রী হিসেবে আবেদন"
      description="NID, দক্ষতা আর এলাকা দিয়ে আবেদনের ফর্ম শীঘ্রই আসছে।"
    />
  );
}
