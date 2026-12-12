import { formatTaka, toBanglaDigits, type CommissionsResponse } from '@mistri/shared';
import { HandCoins, TriangleAlert } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Total due, how many jobs, since when, the red warning when past the limit, and "pay". */
export function DueSummary({ meta }: { meta: CommissionsResponse['meta'] }) {
  const hasDue = meta.dueTotal > 0;
  const tone = hasDue ? 'text-destructive' : 'text-primary';
  const since = meta.oldestDueAt ? ` · সবচেয়ে পুরোনোটা ${formatDate(meta.oldestDueAt)}-এর` : '';
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <p className="flex items-center gap-2 text-muted-foreground">
              <HandCoins className={cn('size-5', tone)} aria-hidden />
              মোট কমিশন বকেয়া
            </p>
            <p className={cn('text-3xl font-bold', tone)}>{formatTaka(meta.dueTotal)}</p>
            <p className="text-muted-foreground">
              {hasDue
                ? `${toBanglaDigits(meta.dueCount)}টি কাজের কমিশন${since}`
                : 'কোনো বকেয়া নেই। ধন্যবাদ!'}
            </p>
          </div>
          {hasDue ? (
            <Button asChild size="lg" variant="action" className="h-11 w-full px-5 sm:w-fit">
              <Link href="/commissions/pay">বকেয়া পরিশোধ করুন</Link>
            </Button>
          ) : null}
        </div>
        {meta.overdue ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2.5 font-medium text-destructive"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            বকেয়ার সীমা পার হয়েছে। দ্রুত পরিশোধ করুন, নইলে অ্যাকাউন্ট সাময়িক নিষ্ক্রিয় হতে পারে।
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          গ্রাহক টাকা আপনাকে সরাসরি দেন, তাই প্রতিটা নিশ্চিত কাজের কমিশন বকেয়া হিসেবে জমা হয়।
        </p>
      </CardContent>
    </Card>
  );
}
