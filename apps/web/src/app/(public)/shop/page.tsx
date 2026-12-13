import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';

import { Button } from '@/components/ui/button';
import { CartLink } from '@/features/shop/components/cart-link';
import { MySkillShelves } from '@/features/shop/components/my-skill-shelves';
import { ProductList } from '@/features/shop/components/product-list';
import { parseRole, SESSION_COOKIE } from '@/server/session-cookies';

export const metadata: Metadata = {
  title: 'শপ',
  description: 'মিস্ত্রী ২৪/৭ শপে তার, সুইচ, পাইপ আর কাজের যন্ত্রপাতি। কাজের বিভাগ ধরে পণ্য আর দাম দেখুন।',
};

export default function ShopPage() {
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">শপ</h1>
        <div className="flex gap-2">
          <Suspense>
            <OrdersLink />
          </Suspense>
          <CartLink />
        </div>
      </div>
      <Suspense>
        <ShelvesForWorker />
      </Suspense>
      {/* The filters are read from the URL, which needs a Suspense boundary. */}
      <Suspense>
        <ProductList />
      </Suspense>
    </section>
  );
}

/** Only for people who can have orders: a guest or an admin has none. */
async function OrdersLink() {
  const role = parseRole((await cookies()).get(SESSION_COOKIE)?.value);
  if (role !== 'CUSTOMER' && role !== 'WORKER') return null;
  return (
    <Button asChild variant="outline" className="h-11 bg-card px-4">
      <Link href="/orders">আমার অর্ডার</Link>
    </Button>
  );
}

async function ShelvesForWorker() {
  const role = parseRole((await cookies()).get(SESSION_COOKIE)?.value);
  return role === 'WORKER' ? <MySkillShelves /> : null;
}
