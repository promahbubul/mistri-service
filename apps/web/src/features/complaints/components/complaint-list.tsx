'use client';

import {
  COMPLAINT_STATUS_LABELS,
  COMPLAINT_STATUSES,
  type Complaint,
  type ComplaintStatus,
} from '@/contracts';
import { MessageSquareWarning } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';

import { COMPLAINT_HINTS } from '../complaints';
import { useComplaints } from '../hooks';

import { ComplaintResolution, ComplaintStatusBadge } from './complaint-parts';

/** The caller's own complaints, newest first. */
export function ComplaintList() {
  const [status, setStatus] = useState<ComplaintStatus | undefined>(undefined);
  const list = useComplaints(status);
  const complaints = list.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="কোন অভিযোগ দেখবেন" className="flex flex-wrap gap-2">
        <Chip selected={status === undefined} onClick={() => setStatus(undefined)}>
          সব
        </Chip>
        {COMPLAINT_STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setStatus(value)}>
            {COMPLAINT_STATUS_LABELS[value]}
          </Chip>
        ))}
      </div>

      {list.isPending ? (
        <ul aria-busy className="flex flex-col gap-3">
          {Array.from({ length: 2 }, (_, i) => (
            <li key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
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
          illustration="complaints"
          title={status ? 'এই অবস্থায় কোনো অভিযোগ নেই' : 'আপনি কোনো অভিযোগ করেননি'}
          description={status ? undefined : 'কাজ, টাকা বা অন্য কিছু নিয়ে সমস্যা হলে আমাদের জানান।'}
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
function ComplaintCard({ complaint }: { complaint: Complaint }) {
  const { booking, against, status } = complaint;
  const hint = COMPLAINT_HINTS[status];
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{formatDateTime(complaint.createdAt)}</p>
          <ComplaintStatusBadge status={status} />
        </div>
        <p className="break-words whitespace-pre-line">{complaint.description}</p>
        {against?.name ? (
          <p className="text-sm text-muted-foreground">যাঁর বিরুদ্ধে: {against.name}</p>
        ) : null}
        {booking ? (
          <Link
            href={`/booking/${booking.id}`}
            className="w-fit py-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            বুকিং {booking.bookingNo} দেখুন
          </Link>
        ) : null}
        {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
        <ComplaintResolution complaint={complaint} />
      </CardContent>
    </Card>
  );
}
