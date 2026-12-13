import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { SettlementView } from '@/features/commissions/components/settlement-view';

export const metadata: Metadata = { title: 'বকেয়া পরিশোধ' };

export default function PayCommissionPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/commissions"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        কমিশন ও বকেয়া
      </Link>
      <h1 className="text-2xl font-bold">বকেয়া পরিশোধ</h1>
      <SettlementView />
    </section>
  );
}
