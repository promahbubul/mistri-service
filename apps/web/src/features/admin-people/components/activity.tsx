'use client';

import {
  COMMISSION_STATUS_LABELS,
  formatTaka,
  type AdminCommission,
  type AdminComplaint,
  type AdminOrder,
  type BookingSummary,
} from '@/contracts';
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ANY_DAY } from '@/components/data-table/date-range-filter';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAdminBookings } from '@/features/admin-bookings/hooks';
import { useAdminCommissions } from '@/features/admin-commissions/hooks';
import { useAdminComplaints } from '@/features/admin-complaints/hooks';
import { useAdminOrders } from '@/features/admin-orders/hooks';
import { BookingStatusBadge } from '@/features/bookings/components/status-badge';
import { ComplaintStatusBadge } from '@/features/complaints/components/complaint-parts';
import { OrderStatusBadge } from '@/features/shop/components/order-status-badge';
import { itemsText } from '@/features/shop/orders';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';

const SHOWN = 10;

type Page<T> = { data: T[]; meta: { nextCursor: string | null } };

/** A short list about one person, newest first, with "আরও দেখুন". */
export function ActivityList<T extends { id: string }>({
  title,
  empty,
  list,
  children,
}: {
  title: string;
  empty: string;
  list: UseInfiniteQueryResult<InfiniteData<Page<T>>>;
  children: (row: T) => ReactNode;
}) {
  const rows = list.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {list.isPending ? (
          <div aria-busy className="h-16 animate-pulse rounded-lg bg-muted">
            <span className="sr-only">{title} আনা হচ্ছে…</span>
          </div>
        ) : list.isError && rows.length === 0 ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
            {toApiError(list.error).message}
            <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
              আবার চেষ্টা করুন
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => (
              <li key={row.id}>{children(row)}</li>
            ))}
          </ul>
        )}
        {list.hasNextPage ? (
          <Button
            variant="outline"
            className="h-10 w-fit px-4"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও দেখুন'}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Two lines on the left, the status on the right; with `href` the whole row opens that page. */
export function ActivityRow({
  href,
  title,
  detail,
  side,
}: {
  href?: string;
  title: ReactNode;
  detail: ReactNode;
  side: ReactNode;
}) {
  const content = (
    <>
      <span className="flex min-w-0 flex-col">
        <span className="font-medium break-words">{title}</span>
        <span className="text-sm text-muted-foreground">{detail}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">{side}</span>
    </>
  );
  const className = 'flex items-center justify-between gap-3 py-2.5';
  return href ? (
    <Link
      href={href}
      className={`${className} rounded-lg outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50`}
    >
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

/** A customer's bookings, or a worker's jobs. */
export function PersonBookings({
  title,
  customerId,
  workerId,
}: {
  title: string;
  customerId?: string;
  workerId?: string;
}) {
  const list = useAdminBookings(
    { status: undefined, day: '', q: undefined, customerId, workerId },
    SHOWN,
  );
  return (
    <ActivityList<BookingSummary> title={title} empty="এখনো কোনো বুকিং নেই।" list={list}>
      {(booking) => (
        <ActivityRow
          href={`/admin/bookings/${booking.id}`}
          title={`${booking.skill.nameBn} · ${booking.bookingNo}`}
          detail={`${formatDateTime(booking.scheduledAt)} · ${booking.area.nameBn}`}
          side={
            <>
              <BookingStatusBadge status={booking.status} />
              {booking.finalAmount === null ? null : (
                <span className="text-sm font-semibold">{formatTaka(booking.finalAmount)}</span>
              )}
            </>
          }
        />
      )}
    </ActivityList>
  );
}

export function PersonOrders({ buyerId }: { buyerId: string }) {
  const list = useAdminOrders(
    {
      status: undefined,
      paymentStatus: undefined,
      deliveryMethod: undefined,
      q: undefined,
      buyerId,
    },
    SHOWN,
  );
  return (
    <ActivityList<AdminOrder> title="শপের অর্ডার" empty="এখনো কোনো অর্ডার নেই।" list={list}>
      {(order) => (
        <ActivityRow
          href={`/admin/orders/${order.id}`}
          title={`${order.orderNo} · ${itemsText(order.items)}`}
          detail={formatDateTime(order.createdAt)}
          side={
            <>
              <OrderStatusBadge status={order.status} />
              <span className="text-sm font-semibold">{formatTaka(order.total)}</span>
            </>
          }
        />
      )}
    </ActivityList>
  );
}

export function PersonCommissions({ workerId }: { workerId: string }) {
  const list = useAdminCommissions('ALL', workerId, ANY_DAY, SHOWN);
  const due = list.data?.pages[0]?.meta.dueTotal ?? 0;
  return (
    <ActivityList<AdminCommission>
      title={due > 0 ? `কমিশন · বকেয়া ${formatTaka(due)}` : 'কমিশন'}
      empty="এখনো কোনো কমিশন নেই।"
      list={list}
    >
      {(commission) => (
        <ActivityRow
          href={`/admin/bookings/${commission.bookingId}`}
          title={`বুকিং ${commission.bookingNo}`}
          detail={formatDateTime(commission.createdAt)}
          side={
            <>
              <span className="font-semibold">{formatTaka(commission.amount)}</span>
              <span className="text-sm text-muted-foreground">
                {COMMISSION_STATUS_LABELS[commission.status]}
              </span>
            </>
          }
        />
      )}
    </ActivityList>
  );
}

/** Complaints this person made or that are about them. `userId` is the account, not the worker. */
export function PersonComplaints({ userId }: { userId: string }) {
  const list = useAdminComplaints({ status: undefined, userId }, SHOWN);
  return (
    <ActivityList<AdminComplaint> title="অভিযোগ" empty="কোনো অভিযোগ নেই।" list={list}>
      {(complaint) => (
        <ActivityRow
          href={complaint.booking ? `/admin/bookings/${complaint.booking.id}` : undefined}
          title={<span className="line-clamp-2">{complaint.description}</span>}
          detail={`${complaint.raisedBy.id === userId ? 'নিজে করেছেন' : 'এঁর বিরুদ্ধে'} · ${formatDateTime(complaint.createdAt)}`}
          side={<ComplaintStatusBadge status={complaint.status} />}
        />
      )}
    </ActivityList>
  );
}
