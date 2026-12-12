import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { EarningsView } from '@/features/earnings/components/earnings-view';

export const metadata: Metadata = { title: 'আয় ও পেমেন্ট হিসাব' };

export default function EarningsPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/dashboard"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        আমার ড্যাশবোর্ড
      </Link>
      <h1 className="text-2xl font-bold">আয় ও পেমেন্ট হিসাব</h1>
      <EarningsView />
    </section>
  );
}
