import type { Metadata } from 'next';

import { CheckoutView } from '@/features/shop/components/checkout-view';

export const metadata: Metadata = { title: 'অর্ডার দিন' };

export default function CheckoutPage() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">অর্ডার দিন</h1>
      <CheckoutView />
    </section>
  );
}
