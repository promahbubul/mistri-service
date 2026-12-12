import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { CommissionsView } from '@/features/commissions/components/commissions-view';

export const metadata: Metadata = { title: 'কমিশন ও বকেয়া' };

export default function CommissionsPage() {
  return (
    <section className="flex flex-col gap-4">
      <Link
        href="/dashboard"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        আমার ড্যাশবোর্ড
      </Link>
      <h1 className="text-2xl font-bold">কমিশন ও বকেয়া</h1>
      <CommissionsView />
    </section>
  );
}
