'use client';

import {
  COMPLAINT_STATUSES,
  COMPLAINT_STATUS_LABELS,
  ROLE_LABELS,
  formatPhoneLocal,
  type AdminComplaint,
  type ComplaintStatus,
} from '@mistri/shared';
import { MessageSquareWarning, Phone } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useAdminComplaints } from '../hooks';

import { ComplaintActions } from './complaint-actions';

const TONES: Record<ComplaintStatus, string> = {
  OPEN: 'bg-destructive/10 text-destructive',
  IN_REVIEW: 'bg-action/15 text-foreground',
  RESOLVED: 'bg-primary/10 text-primary',
  REJECTED: 'bg-muted text-muted-foreground',
};

/** The admin's "অভিযোগ": opens on the ones nobody has looked at yet. */
export function AdminComplaintsView() {
  const [status, setStatus] = useState<ComplaintStatus | undefined>('OPEN');
  const list = useAdminComplaints(status);
  const complaints = list.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div role="group" aria-label="কোন অভিযোগ দেখবেন" className="flex flex-wrap gap-2">
        {COMPLAINT_STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setStatus(value)}>
            {COMPLAINT_STATUS_LABELS[value]}
          </Chip>
        ))}
        <Chip selected={status === undefined} onClick={() => setStatus(undefined)}>
          সব
        </Chip>
      </div>

      {list.isPending ? (
        <ul aria-busy className="flex flex-col gap-3">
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
          title={status === 'OPEN' ? 'নতুন কোনো অভিযোগ নেই' : 'এই তালিকায় কোনো অভিযোগ নেই'}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {complaints.map((complaint) => (
              <li key={complaint.id}>
                <ComplaintCard complaint={complaint} />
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

/** Everything about one complaint: the api has no route for a single one. */
function ComplaintCard({ complaint }: { complaint: AdminComplaint }) {
  const { booking, raisedBy, against, resolution, resolvedAt, resolvedBy } = complaint;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{formatDateTime(complaint.createdAt)}</p>
          <Badge variant="secondary" className={cn(TONES[complaint.status])}>
            {COMPLAINT_STATUS_LABELS[complaint.status]}
          </Badge>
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
        {resolution ? (
          <div className="flex flex-col gap-1 rounded-lg bg-muted px-4 py-3">
            <p className="text-sm font-semibold">সিদ্ধান্ত</p>
            <p className="break-words whitespace-pre-line">{resolution}</p>
            {resolvedAt ? (
              <p className="text-sm text-muted-foreground">
                {formatDateTime(resolvedAt)}
                {resolvedBy?.name ? ` · ${resolvedBy.name}` : ''}
              </p>
            ) : null}
          </div>
        ) : null}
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
