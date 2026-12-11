import type { Metadata } from 'next';

import { PagePlaceholder } from '@/components/layout/page-placeholder';

export const metadata: Metadata = { title: 'লগইন' };

export default function LoginPage() {
  return (
    <PagePlaceholder title="লগইন" description="ফোন নম্বর আর পাসওয়ার্ড দিয়ে লগইন এখানে আসবে (K3)।" />
  );
}
