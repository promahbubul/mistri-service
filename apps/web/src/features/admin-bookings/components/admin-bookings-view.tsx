'use client';

import { BOOKING_STATUSES, BOOKING_STATUS_LABELS, type BookingStatus } from '@mistri/shared';
import { CalendarSearch, Search, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { searchText } from '@/features/admin-workers/actions';
import { BookingCard } from '@/features/bookings/components/booking-list';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';

import { useAdminBookings } from '../hooks';

/** The admin's "বুকিং": opens on the bookings that still need a worker. */
export function AdminBookingsView() {
  const [status, setStatus] = useState<BookingStatus | undefined>('PENDING');
  const [day, setDay] = useState('');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const list = useAdminBookings({ status, day, q });
  const bookings = list.data?.pages.flatMap((page) => page.data) ?? [];

  const search = (event: FormEvent) => {
    event.preventDefault();
    const next = searchText(typed);
    setQ(next);
    // Someone looking for one booking does not know its status or day.
    if (next) {
      setStatus(undefined);
      setDay('');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <form role="search" className="flex gap-2 sm:max-w-xl" onSubmit={search}>
        <Input
          type="search"
          aria-label="বুকিং নম্বর বা গ্রাহকের ফোন দিয়ে খুঁজুন"
          placeholder="বুকিং নম্বর বা গ্রাহকের ফোন"
          className="h-11 flex-1"
          maxLength={50}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            if (event.target.value === '') setQ(undefined);
          }}
        />
        <Button type="submit" size="lg" className="h-11 px-4">
          <Search aria-hidden />
          খুঁজুন
        </Button>
      </form>
      <div role="group" aria-label="কোন বুকিং দেখবেন" className="flex flex-wrap gap-2">
        {BOOKING_STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setStatus(value)}>
            {BOOKING_STATUS_LABELS[value]}
          </Chip>
        ))}
        <Chip selected={status === undefined} onClick={() => setStatus(undefined)}>
          সব
        </Chip>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="booking-day">কাজের দিন</Label>
        <Input
          id="booking-day"
          type="date"
          className="h-11 w-44"
          value={day}
          onChange={(event) => setDay(event.target.value)}
        />
        {day ? (
          <Button variant="outline" size="lg" className="h-11" onClick={() => setDay('')}>
            <X aria-hidden />
            যেকোনো দিন
          </Button>
        ) : null}
      </div>
      {q ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p className="break-all">&quot;{q}&quot; দিয়ে খোঁজা হচ্ছে</p>
          <Button
            variant="outline"
            onClick={() => {
              setTyped('');
              setQ(undefined);
            }}
          >
            <X aria-hidden />
            খোঁজা মুছুন
          </Button>
        </div>
      ) : null}

      {list.isPending ? (
        <ul aria-busy className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="h-36 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">বুকিং আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && bookings.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarSearch}
          title={
            q || day
              ? 'কোনো বুকিং পাওয়া যায়নি'
              : status === 'PENDING'
                ? 'মিস্ত্রীর অপেক্ষায় কোনো বুকিং নেই'
                : 'এই তালিকায় কোনো বুকিং নেই'
          }
          description={q || day ? 'নম্বর বা দিন মিলিয়ে দেখুন, কিংবা "সব" বেছে খুঁজুন।' : undefined}
        />
      ) : (
        <>
          <ul className="grid gap-3 xl:grid-cols-2">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <BookingCard
                  booking={booking}
                  person={booking.worker?.name ?? null}
                  href={`/admin/bookings/${booking.id}`}
                />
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
