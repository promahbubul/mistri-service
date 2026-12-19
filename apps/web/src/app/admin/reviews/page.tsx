import type { Metadata } from 'next';

import { PageHeader } from '@/components/layout/page-header';
import { AdminReviewsView } from '@/features/admin-reviews/components/admin-reviews-view';

export const metadata: Metadata = { title: 'রিভিউ' };

export default function AdminReviewsPage() {
  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        title="রিভিউ"
        description="গ্রাহকরা মিস্ত্রীদের নিয়ে কী লিখেছেন। বাজে বা ভুয়া রিভিউ লুকিয়ে রাখা যায়।"
      />
      <AdminReviewsView />
    </section>
  );
}
