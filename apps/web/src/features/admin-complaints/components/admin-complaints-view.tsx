'use client';

import {
  COMPLAINT_STATUSES,
  COMPLAINT_STATUS_LABELS,
  type AdminComplaint,
  type ComplaintStatus,
} from '@/contracts';
import { MessageSquareWarning } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { ANY_DAY, DateRangeFilter } from '@/components/data-table/date-range-filter';
import { FilterBar, StatusTabs } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { searchText } from '@/features/admin-workers/actions';
import { ComplaintStatusBadge } from '@/features/complaints/components/complaint-parts';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';
import { formatDateTime } from '@/lib/format';

import { useAdminComplaints } from '../hooks';

import { complaintColumns } from './complaint-columns';

/** The admin's "অভিযোগ": opens on the ones nobody has looked at yet. */
export function AdminComplaintsView() {
  const [status, setStatus] = useState<ComplaintStatus | undefined>('OPEN');
  const [pageSize, setPageSize] = usePageSize();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const [days, setDays] = useState(ANY_DAY);
  const filter = { status, q, ...days };
  const list = useAdminComplaints(filter, pageSize);
  const pager = usePager(list, [filter, pageSize]);
  const complaints = pager.rows;
  const filtered = Boolean(q ?? (days.from || days.to));

  return (
    <div className="flex w-full flex-col gap-4">
      <StatusTabs
        label="কোন অভিযোগ দেখবেন"
        value={status}
        options={COMPLAINT_STATUSES.map(
          (value) => [value, COMPLAINT_STATUS_LABELS[value]] as const,
        )}
        onChange={setStatus}
      />
      <FilterBar
        onClear={
          filtered
            ? () => {
                setTyped('');
                setQ(undefined);
                setDays(ANY_DAY);
              }
            : undefined
        }
      >
        <SearchBox
          label="বুকিং নম্বর, নাম বা ফোন দিয়ে খুঁজুন"
          placeholder="বুকিং নম্বর, নাম বা ফোন"
          maxLength={50}
          normalize={searchText}
          value={typed}
          onValueChange={setTyped}
          onSearch={(next) => {
            setQ(next);
            // Someone looking for one complaint does not know its status.
            if (next) setStatus(undefined);
          }}
        />
        <DateRangeFilter id="complaint" value={days} onChange={setDays} />
      </FilterBar>

      {list.isPending ? (
        <DataTableSkeleton />
      ) : list.isError && complaints.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : complaints.length === 0 ? (
        <EmptyState
          icon={MessageSquareWarning}
          title={
            filtered
              ? 'এমন কোনো অভিযোগ পাওয়া যায়নি'
              : status === 'OPEN'
                ? 'নতুন কোনো অভিযোগ নেই'
                : 'এই তালিকায় কোনো অভিযোগ নেই'
          }
        />
      ) : (
        <>
          <DataTable
            label="অভিযোগ"
            columns={complaintColumns}
            data={complaints}
            getRowId={(complaint) => complaint.id}
            rowHref={(complaint) => `/admin/complaints/${complaint.id}`}
            renderCard={(complaint) => <ComplaintCard complaint={complaint} />}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

/** One complaint as a card, for phones. */
function ComplaintCard({ complaint }: { complaint: AdminComplaint }) {
  const { booking, raisedBy, against } = complaint;
  return (
    <Link
      href={`/admin/complaints/${complaint.id}`}
      className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-soft outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{formatDateTime(complaint.createdAt)}</span>
        <ComplaintStatusBadge status={complaint.status} />
      </span>
      <span className="line-clamp-3 font-medium break-words">{complaint.description}</span>
      <span className="text-sm text-muted-foreground">
        {raisedBy.name ?? 'নাম দেওয়া নেই'}
        {against ? ` → ${against.name ?? 'নাম দেওয়া নেই'}` : ''}
        {booking ? ` · ${booking.bookingNo}` : ''}
      </span>
    </Link>
  );
}
