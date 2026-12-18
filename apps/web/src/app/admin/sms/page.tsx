import type { Metadata } from 'next';
import { Suspense } from 'react';

import { SmsTabs } from '@/features/admin-sms/components/sms-tabs';

export const metadata: Metadata = { title: 'SMS' };

export default function AdminSmsPage() {
  return (
    <section className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">SMS</h1>
        <p className="text-muted-foreground">
          OTP যে SMS সার্ভিসে যায় তার সেটিং, ব্যালেন্স, প্রতিটি SMS-এর হিসাব আর ভুয়া অ্যাকাউন্ট ঠেকানোর
          নিয়ম।
        </p>
      </div>
      <Suspense fallback={<div aria-busy className="h-64 animate-pulse rounded-xl bg-muted" />}>
        <SmsTabs />
      </Suspense>
    </section>
  );
}
