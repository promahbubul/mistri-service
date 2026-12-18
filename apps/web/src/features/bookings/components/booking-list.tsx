'use client';

import { formatTaka, type BookingScope, type BookingSummary } from '@/contracts';
import { CalendarClock, MapPin, UserRound, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { EmptyState, type EmptyIllustration } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';

import { useBookingList } from '../hooks';

import { Chip } from './chip';
import { BookingStatusBadge } from './status-badge';

const SCOPE_LABELS: Record<BookingScope, string> = { active: 'চলমান', past: 'আগের' };

export interface BookingListEmpty {
  icon: LucideIcon;
  illustration?: EmptyIllustration;
  title: string;
  description: string;
  action?: ReactNode;
}

/**
 * "চলমান" / "আগের" bookings; "আরও দেখুন" loads the next page. The customer's "আমার বুকিং" and
 * the worker's "আমার কাজ" are the same list: the api returns the caller's own.
 */
export function BookingList({
  empty,
  personOf,
}: {
  empty: Record<BookingScope, BookingListEmpty>;
  /** The name shown on each card, e.g. the assigned worker. */
  personOf?: (booking: BookingSummary) => string | null;
}) {
  const [scope, setScope] = useState<BookingScope>('active');
  const list = useBookingList(scope);
  const bookings = list.data?.pages.flatMap((page) => page.data) ?? [];
  const emptyState = empty[scope];

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="কোন বুকিং দেখবেন" className="flex gap-2">
        {(['active', 'past'] as const).map((value) => (
          <Chip key={value} selected={scope === value} onClick={() => setScope(value)}>
            {SCOPE_LABELS[value]}
          </Chip>
        ))}
      </div>

      {list.isPending ? (
        <ul aria-busy className="grid gap-3 sm:grid-cols-2">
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
          icon={emptyState.icon}
          illustration={emptyState.illustration}
          title={emptyState.title}
          description={emptyState.description}
          action={emptyState.action}
        />
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <BookingCard booking={booking} person={personOf?.(booking)} />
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

export function BookingCard({
  booking,
  person,
  href = `/booking/${booking.id}`,
}: {
  booking: BookingSummary;
  person?: string | null;
  href?: string;
}) {
  return (
    <Link
      href={href}
      // A detail panel (`?view=`) opens over the list where it is.
      scroll={!href.includes('?')}
      aria-label={`${booking.skill.nameBn}, বুকিং ${booking.bookingNo}`}
      className="group flex h-full flex-col gap-1.5 rounded-lg border bg-card p-4 transition-all outline-none hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-raised focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2.5 font-semibold">
          <span className="flex size-9 items-center justify-center rounded-md bg-secondary text-primary">
            <SkillIcon name={booking.skill.icon} className="size-5" />
          </span>
          <span className="text-base group-hover:text-primary">{booking.skill.nameBn}</span>
        </span>
        <BookingStatusBadge status={booking.status} />
      </div>
      <Line icon={CalendarClock}>{formatDateTime(booking.scheduledAt)}</Line>
      <Line icon={MapPin} muted>
        {booking.area.nameBn}
      </Line>
      {person !== undefined ? (
        <Line icon={UserRound} muted>
          {person ?? 'মিস্ত্রী এখনো ঠিক হয়নি'}
        </Line>
      ) : null}
      <div className="mt-auto -mx-4 -mb-4 flex items-center justify-between border-t px-4 py-3 text-sm">
        <span className="font-medium text-muted-foreground">{booking.bookingNo}</span>
        {booking.finalAmount !== null ? (
          <span className="font-bold text-foreground">বিল {formatTaka(booking.finalAmount)}</span>
        ) : null}
      </div>
    </Link>
  );
}

function Line({
  icon: Icon,
  muted = false,
  children,
}: {
  icon: LucideIcon;
  muted?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={
        muted ? 'flex items-center gap-2 text-muted-foreground' : 'flex items-center gap-2'
      }
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      {children}
    </span>
  );
}
