'use client';

import {
  COMPLAINT_STATUSES,
  COMPLAINT_STATUS_LABELS,
  ROLE_LABELS,
  formatPhoneLocal,
  type AdminComplaint,
  type ComplaintStatus,
} from '@/contracts';
import { MessageSquareWarning, Phone } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { ANY_DAY, DateRangeFilter } from '@/components/data-table/date-range-filter';
import { FilterBar, StatusTabs } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { Card, CardContent } from '@/components/ui/card';
import { searchText } from '@/features/admin-workers/actions';
import {
  ComplaintResolution,
  ComplaintStatusBadge,
} from '@/features/complaints/components/complaint-parts';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';
import { formatDateTime } from '@/lib/format';

import { useAdminComplaints } from '../hooks';

import { ComplaintActions } from './complaint-actions';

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
        <ul aria-busy className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="h-52 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">অভিযোগ আনা হচ্ছে…</li>
        </ul>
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
          <ul className="grid items-start gap-3 xl:grid-cols-2">
            {complaints.map((complaint) => (
              <li key={complaint.id}>
                <ComplaintCard complaint={complaint} />
              </li>
            ))}
          </ul>
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

/** Everything about one complaint: the api has no route for a single one. */
function ComplaintCard({ complaint }: { complaint: AdminComplaint }) {
  const { booking, raisedBy, against } = complaint;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{formatDateTime(complaint.createdAt)}</p>
          <ComplaintStatusBadge status={complaint.status} />
        </div>
        <p className="break-words whitespace-pre-line">{complaint.description}</p>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Party label="অভিযোগ করেছেন" person={raisedBy} />
          {against ? <Party label="যাঁর বিরুদ্ধে" person={against} /> : null}
        </dl>
        {booking ? (
          <Link
            href={`/admin/bookings/${booking.id}`}
            className="w-fit py-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            বুকিং {booking.bookingNo} দেখুন
          </Link>
        ) : (
          <p className="text-sm text-muted-foreground">কোনো বুকিংয়ের সাথে যুক্ত নয়</p>
        )}
        <ComplaintResolution complaint={complaint} resolvedBy={complaint.resolvedBy?.name} />
        <ComplaintActions complaint={complaint} />
      </CardContent>
    </Card>
  );
}

function Party({ label, person }: { label: string; person: AdminComplaint['raisedBy'] }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex flex-col">
        <span className="font-medium break-words">
          {person.name ?? 'নাম দেওয়া নেই'} ({ROLE_LABELS[person.role]})
        </span>
        <a
          href={`tel:${person.phone}`}
          className="flex w-fit items-center gap-1.5 py-1 font-medium text-primary underline-offset-4 hover:underline"
        >
          <Phone className="size-4" aria-hidden />
          {formatPhoneLocal(person.phone)}
        </a>
      </dd>
    </div>
  );
}
