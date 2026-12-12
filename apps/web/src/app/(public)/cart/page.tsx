import type { Metadata } from 'next';

import { CartView } from '@/features/shop/components/cart-view';

export const metadata: Metadata = { title: 'কার্ট', robots: { index: false } };

export default function CartPage() {
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">কার্ট</h1>
      <CartView />
    </section>
  );
}
