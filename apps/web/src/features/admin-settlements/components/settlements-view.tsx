'use client';

import { SETTLEMENT_STATUSES, SETTLEMENT_STATUS_LABELS, type SettlementStatus } from '@/contracts';
import { BadgeCheck } from 'lucide-react';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';

import { useAdminSettlements } from '../hooks';

import { SettlementCard } from './settlement-card';

const EMPTY: Record<SettlementStatus | 'ALL', { title: string; description: string }> = {
  ALL: {
    title: 'এখনো কোনো পরিশোধ আসেনি',
    description: 'মিস্ত্রী কমিশন পাঠিয়ে TrxID দিলে এখানে দেখাবে।',
  },
  PENDING: {
    title: 'যাচাইয়ের অপেক্ষায় কিছু নেই',
    description: 'মিস্ত্রী কমিশন পাঠিয়ে TrxID দিলে এখানে আসবে।',
  },
  VERIFIED: {
    title: 'যাচাইকৃত পরিশোধ নেই',
    description: 'কোনো পরিশোধ অনুমোদন করলে এখানে দেখাবে।',
  },
  REJECTED: {
    title: 'প্রত্যাখ্যাত পরিশোধ নেই',
    description: 'কোনো পরিশোধ প্রত্যাখ্যান করলে এখানে দেখাবে।',
  },
};

/** "পরিশোধ যাচাই": the payments workers sent. Opens on the ones waiting for a decision. */
export function SettlementsView() {
  const [status, setStatus] = useState<SettlementStatus | undefined>('PENDING');
  const [pageSize, setPageSize] = usePageSize();
  const list = useAdminSettlements(status, pageSize);
  const pager = usePager(list, [status, pageSize]);
  const settlements = pager.rows;
  const empty = EMPTY[status ?? 'ALL'];

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="কোন পরিশোধ দেখবেন" className="flex flex-wrap gap-2">
        {SETTLEMENT_STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setStatus(value)}>
            {SETTLEMENT_STATUS_LABELS[value]}
          </Chip>
        ))}
        <Chip selected={status === undefined} onClick={() => setStatus(undefined)}>
          সব
        </Chip>
      </div>

      {list.isPending ? (
        <ul aria-busy className="grid items-start gap-3 xl:grid-cols-2">
          {Array.from({ length: 2 }, (_, i) => (
            <li key={i} className="h-72 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">পরিশোধের তালিকা আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && settlements.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : settlements.length === 0 ? (
        <EmptyState icon={BadgeCheck} title={empty.title} description={empty.description} />
      ) : (
        <>
          <ul className="grid items-start gap-3 xl:grid-cols-2">
            {settlements.map((settlement) => (
              <li key={settlement.id}>
                <SettlementCard settlement={settlement} />
              </li>
            ))}
          </ul>
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}
