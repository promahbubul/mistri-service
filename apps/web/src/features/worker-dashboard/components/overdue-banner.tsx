import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@mistri/shared';
import { TriangleAlert } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';

/** Red warning when commission is overdue (contract: `commission.overdue`), with "pay now". */
export function OverdueBanner({ commission }: { commission: WorkerDashboard['commission'] }) {
  if (!commission.overdue) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive bg-destructive/10 p-4 text-destructive"
    >
      <TriangleAlert className="size-6 shrink-0" aria-hidden />
      <div className="min-w-48 flex-1">
        <p className="font-semibold">কমিশন বকেয়া মেয়াদ পার হয়েছে</p>
        <p className="text-sm">
          {toBanglaDigits(commission.dueCount)}টি কাজের {formatTaka(commission.dueTotal)} দ্রুত পরিশোধ
          করুন, নইলে অ্যাকাউন্ট সাময়িক নিষ্ক্রিয় হতে পারে।
        </p>
      </div>
      <Button asChild variant="action" size="lg" className="h-11 w-full px-5 sm:w-fit">
        <Link href="/commissions/pay">এখনই পরিশোধ করুন</Link>
      </Button>
    </div>
  );
}
