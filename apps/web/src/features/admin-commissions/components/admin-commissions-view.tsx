'use client';

import {
  COMMISSION_STATUS_LABELS,
  formatPhoneLocal,
  formatTaka,
  type AdminCommission,
  type AdminCommissionsResponse,
} from '@/contracts';
import { ReceiptText, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';

import { COMMISSION_FILTERS, type CommissionFilter } from '../filters';
import { useAdminCommissions } from '../hooks';

import { AdminCommissionCard } from './admin-commission-card';
import { commissionColumns } from './commission-columns';

const EMPTY: Record<CommissionFilter, string> = {
  DUE: 'কোনো বকেয়া কমিশন নেই',
  OVERDUE: 'বকেয়ার সীমা পার হওয়া কেউ নেই',
  PAID: 'পরিশোধিত কমিশন নেই',
  WAIVED: 'মওকুফ করা কমিশন নেই',
  ALL: 'এখনো কোনো কমিশন নেই',
};

/** The admin's "কমিশন": totals on top, then every worker's commissions, or one worker's. */
export function AdminCommissionsView() {
  const [filter, setFilter] = useState<CommissionFilter>('DUE');
  const [worker, setWorker] = useState<AdminCommission['worker'] | null>(null);
  const list = useAdminCommissions(filter, worker?.id);
  const commissions = list.data?.pages.flatMap((page) => page.data) ?? [];
  // The api totals only what the filter matches, so all three numbers need the unfiltered list.
  const totals = useAdminCommissions('ALL', worker?.id).data?.pages[0]?.meta;
  const narrowed = worker !== null;
  const onWorker = useMemo(
    () =>
      narrowed
        ? undefined
        : (next: AdminCommission['worker']) => {
            setWorker(next);
            setFilter('ALL');
            window.scrollTo({ top: 0 });
          },
    [narrowed],
  );
  const columns = useMemo(() => commissionColumns(onWorker), [onWorker]);

  return (
    <div className="flex flex-col gap-4">
      {worker ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary/10 p-3">
          <p>
            শুধু <strong>{worker.name ?? formatPhoneLocal(worker.phone)}</strong>-এর কমিশন
          </p>
          <Button variant="outline" className="h-10" onClick={() => setWorker(null)}>
            <X aria-hidden />
            সবারটা দেখুন
          </Button>
        </div>
      ) : null}
      {totals ? <Totals meta={totals} /> : null}
      <div role="group" aria-label="কোন কমিশন দেখবেন" className="flex flex-wrap gap-2">
        {COMMISSION_FILTERS.map(({ value, label }) => (
          <Chip key={value} selected={filter === value} onClick={() => setFilter(value)}>
            {label}
          </Chip>
        ))}
      </div>
      {filter === 'OVERDUE' ? (
        <p className="text-sm text-muted-foreground">
          যেসব মিস্ত্রীর বকেয়া টাকা বা দিনের সীমা পার হয়েছে, তাদের সব বকেয়া।
        </p>
      ) : null}

      {list.isPending ? (
        <DataTableSkeleton />
      ) : list.isError && commissions.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : commissions.length === 0 ? (
        <EmptyState icon={ReceiptText} title={EMPTY[filter]} />
      ) : (
        <>
          <DataTable
            label="কমিশন"
            columns={columns}
            data={commissions}
            getRowId={(commission) => String(commission.id)}
            renderCard={(commission) => (
              <AdminCommissionCard commission={commission} onWorker={onWorker} />
            )}
          />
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

function Totals({ meta }: { meta: AdminCommissionsResponse['meta'] }) {
  const rows = [
    { label: COMMISSION_STATUS_LABELS.DUE, value: meta.dueTotal, tone: 'text-destructive' },
    { label: COMMISSION_STATUS_LABELS.PAID, value: meta.paidTotal, tone: 'text-primary' },
    { label: COMMISSION_STATUS_LABELS.WAIVED, value: meta.waivedTotal, tone: '' },
  ];
  return (
    <dl aria-label="মোট কমিশন" className="grid gap-3 sm:grid-cols-3">
      {rows.map(({ label, value, tone }) => (
        <div
          key={label}
          className="flex items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3 sm:flex-col sm:items-start sm:gap-0.5"
        >
          <dt className="text-muted-foreground">মোট {label}</dt>
          <dd className={`text-xl font-bold ${tone}`}>{formatTaka(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
