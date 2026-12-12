import { formatTaka, toBanglaDigits, type EarningsResponse } from '@mistri/shared';
import { Wallet } from 'lucide-react';

import { Card, CardContent } from '@/components/ui/card';
import { formatDate } from '@/lib/format';

/** What the worker keeps, then how it adds up: bill − commission. */
export function EarningsSummary({ report }: { report: EarningsResponse }) {
  const { range, summary } = report;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="flex items-center gap-2 text-muted-foreground">
            <Wallet className="size-5 text-primary" aria-hidden />
            কমিশন বাদে আপনার আয়
          </p>
          <p className="text-3xl font-bold text-primary">{formatTaka(summary.net)}</p>
          <p className="text-muted-foreground">
            {formatDate(range.from)} – {formatDate(range.to)}
          </p>
        </div>
        <dl className="flex flex-col gap-1 border-t pt-3">
          <Line label="নিশ্চিত হওয়া কাজ" value={`${toBanglaDigits(summary.jobs)}টি`} />
          <Line label="কাজের মোট বিল" value={formatTaka(summary.gross)} />
          <Line label="প্ল্যাটফর্ম কমিশন" value={`− ${formatTaka(summary.commission)}`} />
        </dl>
        <p className="text-xs text-muted-foreground">
          গ্রাহক যে কাজ নিশ্চিত করেছেন শুধু সেগুলোই ধরা হয়েছে। বকেয়া কমিশনও বাদ দেওয়া আছে।
        </p>
      </CardContent>
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
