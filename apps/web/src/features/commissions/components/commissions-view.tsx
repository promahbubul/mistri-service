'use client';

import {
  COMMISSION_STATUSES,
  COMMISSION_STATUS_LABELS,
  type CommissionStatus,
} from '@mistri/shared';
import { ReceiptText } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';

import { useCommissionList } from '../hooks';

import { CommissionCard } from './commission-card';
import { DueSummary } from './due-summary';

const EMPTY: Record<CommissionStatus | 'ALL', { title: string; description: string }> = {
  ALL: {
    title: 'এখনো কোনো কমিশন নেই',
    description: 'গ্রাহক কাজ নিশ্চিত করলে সেই কাজের কমিশন এখানে দেখাবে।',
  },
  DUE: { title: 'কোনো বকেয়া নেই', description: 'সব কমিশন পরিশোধ করা আছে।' },
  PAID: {
    title: 'পরিশোধিত কমিশন নেই',
    description: 'আপনার পাঠানো টাকা অ্যাডমিন মিলিয়ে নিলে কমিশন এখানে আসবে।',
  },
  WAIVED: {
    title: 'মওকুফ করা কমিশন নেই',
    description: 'অ্যাডমিন কোনো কমিশন মওকুফ করলে এখানে দেখাবে।',
  },
};

/** "কমিশন ও বকেয়া": the due totals on top, then every commission, filtered by status. */
export function CommissionsView() {
  const [status, setStatus] = useState<CommissionStatus | undefined>(undefined);
  const list = useCommissionList(status);
  const commissions = list.data?.pages.flatMap((page) => page.data) ?? [];
  // The totals are the same for every filter; the unfiltered list keeps them while a filter loads.
  const all = useCommissionList(undefined);
  const meta = all.data?.pages[0]?.meta;
  const empty = EMPTY[status ?? 'ALL'];

  return (
    <div className="flex flex-col gap-4">
      {meta ? <DueSummary meta={meta} /> : null}
      <div role="group" aria-label="কোন কমিশন দেখবেন" className="flex flex-wrap gap-2">
        <Chip selected={status === undefined} onClick={() => setStatus(undefined)}>
          সব
        </Chip>
        {COMMISSION_STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setStatus(value)}>
            {COMMISSION_STATUS_LABELS[value]}
          </Chip>
        ))}
      </div>

      {list.isPending ? (
        <ul aria-busy className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">কমিশনের হিসাব আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && commissions.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : commissions.length === 0 ? (
        <EmptyState icon={ReceiptText} title={empty.title} description={empty.description} />
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
            {commissions.map((commission) => (
              <li key={commission.id}>
                <CommissionCard commission={commission} />
              </li>
            ))}
          </ul>
          {list.isFetchNextPageError ? (
            <ErrorState onRetry={() => void list.fetchNextPage()} />
          ) : list.hasNextPage ? (
            <Button
              variant="outline"
              size="lg"
              className="h-11 self-center px-6"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও দেখুন'}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}
