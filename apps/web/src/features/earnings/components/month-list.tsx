import { formatTaka, toBanglaDigits, type EarningsResponse } from '@mistri/shared';

import { Card, CardContent } from '@/components/ui/card';
import { formatMonth } from '@/lib/format';
import { cn } from '@/lib/utils';

/** One row per month, newest first (the api sends the oldest first). */
export function MonthList({ months }: { months: EarningsResponse['months'] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">মাস অনুযায়ী আয়</h2>
      <Card>
        <CardContent>
          <ul className="divide-y">
            {[...months].reverse().map((month) => (
              <li
                key={month.month}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="font-medium">{formatMonth(month.month)}</p>
                  <p className="text-muted-foreground">
                    {month.jobs > 0
                      ? `${toBanglaDigits(month.jobs)}টি কাজ · বিল ${formatTaka(month.gross)} · কমিশন ${formatTaka(month.commission)}`
                      : 'কোনো কাজ নেই'}
                  </p>
                </div>
                <span
                  className={cn(
                    'text-base font-semibold',
                    month.jobs > 0 ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {formatTaka(month.net)}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
