'use client';

import { formatTaka, type AdminOrder, type BookingSummary } from '@/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ErrorState } from '@/components/feedback/error-state';
import { Panel } from '@/components/layout/panel';
import { useAdminBookings } from '@/features/admin-bookings/hooks';
import { useAdminOrders } from '@/features/admin-orders/hooks';
import { BookingStatusBadge } from '@/features/bookings/components/status-badge';
import { OrderStatusBadge } from '@/features/shop/components/order-status-badge';
import { itemsText } from '@/features/shop/orders';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';

const SHOWN = 5;

/** The newest bookings and shop orders, side by side on wide screens. */
export function RecentLists() {
  const bookings = useAdminBookings({ status: undefined, day: '', q: undefined }, SHOWN);
  const orders = useAdminOrders(
    { status: undefined, paymentStatus: undefined, deliveryMethod: undefined, q: undefined },
    SHOWN,
  );
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel title="সাম্প্রতিক বুকিং" href="/admin/bookings">
        <Rows<BookingSummary>
          query={bookings}
          rows={bookings.data?.pages[0]?.data}
          empty="এখনো কোনো বুকিং নেই।"
          href={({ id }) => `/admin/bookings/${id}`}
        >
          {(booking) => (
            <Row
              title={`${booking.skill.nameBn} · ${booking.bookingNo}`}
              note={`${formatDateTime(booking.scheduledAt)} · ${booking.worker?.name ?? 'মিস্ত্রী দেওয়া হয়নি'}`}
              badge={<BookingStatusBadge status={booking.status} />}
            />
          )}
        </Rows>
      </Panel>
      <Panel title="সাম্প্রতিক অর্ডার" href="/admin/orders">
        <Rows<AdminOrder>
          query={orders}
          rows={orders.data?.pages[0]?.data}
          empty="এখনো কোনো অর্ডার নেই।"
          href={({ id }) => `/admin/orders/${id}`}
        >
          {(order) => (
            <Row
              title={itemsText(order.items)}
              note={`${order.orderNo} · ${order.buyer.name ?? 'নাম নেই'} · ${formatTaka(order.total)}`}
              badge={<OrderStatusBadge status={order.status} />}
            />
          )}
        </Rows>
      </Panel>
    </div>
  );
}

function Rows<T extends { id: string }>({
  query,
  rows,
  empty,
  href,
  children,
}: {
  query: {
    isPending: boolean;
    error: unknown;
    isRefetching: boolean;
    refetch: () => unknown;
  };
  rows: T[] | undefined;
  empty: string;
  href: (row: T) => string;
  children: (row: T) => ReactNode;
}) {
  if (query.isPending) {
    return (
      <div aria-busy className="h-64 animate-pulse rounded-lg bg-muted">
        <span className="sr-only">তালিকা আনা হচ্ছে…</span>
      </div>
    );
  }
  if (!rows) {
    return (
      <ErrorState
        message={toApiError(query.error).message}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    );
  }
  if (rows.length === 0) return <p className="py-6 text-center text-muted-foreground">{empty}</p>;
  return (
    <ul className="-mx-2 flex flex-col divide-y">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={href(row)}
            className="flex min-h-14 items-center justify-between gap-3 rounded-md px-2 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {children(row)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Row({ title, note, badge }: { title: string; note: string; badge: ReactNode }) {
  return (
    <>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{title}</span>
        <span className="truncate text-sm text-muted-foreground">{note}</span>
      </span>
      <span className="shrink-0">{badge}</span>
    </>
  );
}
