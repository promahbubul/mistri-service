import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';

import { Button } from '@/components/ui/button';
import { CartLink } from '@/features/shop/components/cart-link';
import { MySkillShelves } from '@/features/shop/components/my-skill-shelves';
import { ProductList } from '@/features/shop/components/product-list';
import { parseRole, SESSION_COOKIE } from '@/server/session-cookies';

import bannerImage from '../../../../public/images/pages/shop-banner.webp';

export const metadata: Metadata = {
  title: 'শপ',
  description: 'মিস্ত্রী ২৪/৭ শপে তার, সুইচ, পাইপ আর কাজের যন্ত্রপাতি। কাজের বিভাগ ধরে পণ্য আর দাম দেখুন।',
};

export default function ShopPage() {
  return (
    <section className="container-page flex flex-col gap-6 py-8 sm:py-10">
      <div className="relative overflow-hidden rounded-lg border">
        <Image
          src={bannerImage}
          alt=""
          priority
          placeholder="blur"
          sizes="(min-width: 1280px) 1280px, 100vw"
          className="aspect-[5/2] w-full object-cover object-right sm:aspect-[4/1] lg:aspect-[5/1]"
        />
        <div className="absolute inset-y-0 left-0 flex max-w-[55%] flex-col justify-center gap-1 p-4 sm:p-8">
          <p className="text-xl leading-snug font-bold text-neutral-900 sm:text-3xl">
            কাজের জিনিস এক জায়গায়
          </p>
          <p className="hidden text-neutral-600 sm:block">তার, সুইচ, পাইপ, রং আর যন্ত্রপাতি</p>
        </div>
      </div>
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
