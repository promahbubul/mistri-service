'use client';

import {
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_STATUSES,
  SETTLEMENT_STATUS_LABELS,
  formatTaka,
  type AdminSettlement,
  type SettlementStatus,
} from '@/contracts';
import { BadgeCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { StatusTabs } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { usePageSize, usePager } from '@/lib/pagination';

import { useAdminSettlements } from '../hooks';

import { settlementColumns } from './settlement-columns';
import { SettlementStatusBadge } from './settlement-parts';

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
      <StatusTabs
        label="কোন পরিশোধ দেখবেন"
        value={status}
        options={SETTLEMENT_STATUSES.map(
          (value) => [value, SETTLEMENT_STATUS_LABELS[value]] as const,
        )}
        onChange={setStatus}
      />

      {list.isPending ? (
        <DataTableSkeleton />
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
          <DataTable
            label="পরিশোধ"
            columns={settlementColumns}
            data={settlements}
            getRowId={(settlement) => settlement.id}
            rowHref={(settlement) => `/admin/settlements/${settlement.id}`}
            renderCard={(settlement) => <SettlementCard settlement={settlement} />}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

/** One payment as a card, for phones. */
function SettlementCard({ settlement }: { settlement: AdminSettlement }) {
  return (
    <Link
      href={`/admin/settlements/${settlement.id}`}
      className="flex flex-col gap-1 rounded-xl bg-card p-4 shadow-soft outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-lg font-bold">{formatTaka(settlement.amount)}</span>
        <SettlementStatusBadge status={settlement.status} />
      </span>
      <span className="font-medium break-words">{settlement.worker.name ?? 'নাম দেওয়া নেই'}</span>
      <span className="text-sm text-muted-foreground">
        {PAYMENT_METHOD_LABELS[settlement.method]}{' '}
        <span className="font-mono break-all">{settlement.trxId}</span>
      </span>
      <span className="text-sm text-muted-foreground">{formatDateTime(settlement.createdAt)}</span>
    </Link>
  );
}
