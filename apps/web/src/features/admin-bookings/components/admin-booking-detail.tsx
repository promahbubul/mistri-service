'use client';

import { editableBookingFields, formatTaka, type Booking } from '@/contracts';
import { ArrowLeft, CalendarX2, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { DetailColumns } from '@/components/layout/detail-sheet';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Person, Photos, Timeline } from '@/features/bookings/components/booking-parts';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { BookingStatusBadge } from '@/features/bookings/components/status-badge';
import { useBooking } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';

import { STATUS_HINTS } from '../actions';

import { BookingActions } from './booking-actions';
import { BookingEditForm } from './booking-draft-form';
import { CandidatePicker } from './candidate-picker';

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function AdminBookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminBookingDetail key={id} id={id} />;
}

/** One booking for the admin: both phone numbers, who could do it, and the admin's moves. */
export function AdminBookingDetail({ id }: { id: string }) {
  const query = useBooking(id);

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/admin/bookings"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        সব বুকিং
      </Link>
      {query.data ? (
        <Details booking={query.data} />
      ) : query.isError ? (
        // A malformed id in the address is a 400 from the api.
        [400, 404].includes(toApiError(query.error).status) ? (
          <EmptyState icon={CalendarX2} title="এই বুকিং পাওয়া যায়নি" />
        ) : (
          <ErrorState
            message={toApiError(query.error).message}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
          />
        )
      ) : (
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">বুকিংয়ের তথ্য আনা হচ্ছে…</span>
        </div>
      )}
    </div>
  );
}

function Details({ booking }: { booking: Booking }) {
  const { worker } = booking;
  // What the customer complained about, next to the buttons that settle it.
  const complaint =
    booking.status === 'DISPUTED'
      ? booking.timeline.findLast(
          (entry) => entry.toStatus === 'DISPUTED' && entry.fromStatus !== 'DISPUTED',
        )?.note
      : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{booking.skill.nameBn}</h1>
        <BookingStatusBadge status={booking.status} />
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        বুকিং নম্বর {booking.bookingNo} · বুক করা হয়েছে {formatDateTime(booking.createdAt)}
      </p>

      <DetailColumns
        main={
          <>
            <Card>
              <CardContent className="flex flex-col gap-4">
                <p>{STATUS_HINTS[booking.status]}</p>
                {complaint ? (
                  <p className="rounded-lg bg-destructive/10 px-4 py-3">
                    <span className="font-semibold">গ্রাহকের অভিযোগ: </span>
                    {complaint}
                  </p>
                ) : null}
                {booking.cancelledReason ? (
                  <p className="text-muted-foreground">কারণ: {booking.cancelledReason}</p>
                ) : null}
                {booking.finalAmount !== null ? (
                  <p className="flex items-center justify-between">
                    <span className="text-muted-foreground">মোট বিল</span>
                    <span className="text-2xl font-bold text-primary">
                      {formatTaka(booking.finalAmount)}
                    </span>
                  </p>
                ) : null}
                <BookingActions booking={booking} />
              </CardContent>
            </Card>

            <JobCard booking={booking} />

            {booking.actions.includes('ASSIGN') ? <CandidatePicker booking={booking} /> : null}
            <Photos booking={booking} />
          </>
        }
        side={
          <>
            <Person
              title="গ্রাহক"
              href={`/admin/customers/${booking.customer.id}`}
              name={booking.customer.name}
              phone={booking.customer.phone}
              hiddenPhone="ফোন নম্বর নেই।"
            />
            {worker ? (
              <Person
                title="মিস্ত্রী"
                href={`/admin/workers/${worker.id}`}
                name={worker.name}
                code={worker.workerCode}
                avatarUrl={worker.avatarUrl}
                phone={worker.phone}
                hiddenPhone="ফোন নম্বর নেই।"
              />
            ) : null}
            <Timeline booking={booking} />
          </>
        }
      />
    </>
  );
}

/** Where, when and what, with the form to correct it while the booking is open. */
function JobCard({ booking }: { booking: Booking }) {
  const [editing, setEditing] = useState(false);
  const { requestedWorker } = booking;
  const editable = Object.values(editableBookingFields(booking.status)).some(Boolean);
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">কাজের তথ্য</h2>
          {editable && !editing ? (
            <Button variant="outline" className="h-10 px-4" onClick={() => setEditing(true)}>
              <Pencil className="size-4" aria-hidden />
              তথ্য বদলান
            </Button>
          ) : null}
        </div>
        {editing && editable ? (
          // A booking that moved on meanwhile has other fields to edit.
          <BookingEditForm
            key={booking.status}
            booking={booking}
            onDone={() => setEditing(false)}
          />
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailRow label="কখন" value={formatDateTime(booking.scheduledAt)} />
            <DetailRow label="এলাকা" value={booking.area.nameBn} />
            <DetailRow label="ঠিকানা" value={booking.address} className="sm:col-span-2" />
            <DetailRow label="কাজের বিবরণ" value={booking.description} className="sm:col-span-2" />
            {requestedWorker ? (
              <DetailRow
                label="গ্রাহক যাঁকে চেয়েছেন"
                value={[requestedWorker.name, requestedWorker.workerCode]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ) : null}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
