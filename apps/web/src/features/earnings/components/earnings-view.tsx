'use client';

import { Wallet } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';

import { useEarnings } from '../hooks';
import { EARNINGS_PERIODS, EARNINGS_PERIOD_LABELS, type EarningsPeriod } from '../ranges';

import { EarningsSummary } from './earnings-summary';
import { MonthList } from './month-list';
import { PaymentList } from './payment-list';

/** "আয় ও পেমেন্ট হিসাব": choose a period, then the totals, the months and the payments sent. */
export function EarningsView() {
  const [period, setPeriod] = useState<EarningsPeriod>('THIS_MONTH');
  const earnings = useEarnings(period);
  const report = earnings.data;

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="কোন সময়ের হিসাব দেখবেন" className="flex flex-wrap gap-2">
        {EARNINGS_PERIODS.map((value) => (
          <Chip key={value} selected={period === value} onClick={() => setPeriod(value)}>
            {EARNINGS_PERIOD_LABELS[value]}
          </Chip>
        ))}
      </div>
      {report ? (
        <>
          {report.summary.jobs > 0 ? (
            <>
              <EarningsSummary report={report} />
              {report.months.length > 1 ? <MonthList months={report.months} /> : null}
            </>
          ) : (
            <EmptyState
              icon={Wallet}
              title="এই সময়ে কোনো আয় নেই"
              description="গ্রাহক কাজ নিশ্চিত করলে সেই কাজের আয় এখানে যোগ হবে।"
            />
          )}
          <PaymentList payments={report.payments} />
        </>
      ) : earnings.isError ? (
        <ErrorState
          message={toApiError(earnings.error).message}
          onRetry={() => void earnings.refetch()}
          retrying={earnings.isRefetching}
        />
      ) : (
        <div aria-busy className="h-56 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">আয়ের হিসাব আনা হচ্ছে…</span>
        </div>
      )}
    </div>
  );
}
