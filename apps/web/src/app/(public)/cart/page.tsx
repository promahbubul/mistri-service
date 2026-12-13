import type { Metadata } from 'next';

import { CartView } from '@/features/shop/components/cart-view';

export const metadata: Metadata = { title: 'কার্ট', robots: { index: false } };

export default function CartPage() {
  return (
    <section className="container-page flex flex-col gap-6 py-8 sm:py-10">
      <h1 className="text-2xl font-bold">কার্ট</h1>
      <CartView />
    </section>
  );
}
