'use client';

import { formatTaka } from '@/contracts';
import {
  CalendarCheck,
  CalendarPlus,
  ChevronRight,
  MessageSquareWarning,
  Search,
  ShoppingBag,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { Panel } from '@/components/layout/panel';
import { Button } from '@/components/ui/button';
import { useMe } from '@/features/auth/hooks';
import { BookingCard } from '@/features/bookings/components/booking-list';
import { useBookingList } from '@/features/bookings/hooks';
import { OrderStatusBadge } from '@/features/shop/components/order-status-badge';
import { useOrderList } from '@/features/shop/hooks';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';

const BOOKINGS_SHOWN = 4;
const ORDERS_SHOWN = 4;

const SHORTCUTS: readonly { href: string; title: string; text: string; icon: LucideIcon }[] = [
  {
    href: '/workers',
    title: 'মিস্ত্রী খুঁজুন',
    text: 'রেটিং আর কাজ দেখে বাছুন',
    icon: Search,
  },
  { href: '/shop', title: 'কাজের জিনিস কিনুন', text: 'তার, পাইপ, রং আর আরও', icon: ShoppingBag },
  {
    href: '/complaints',
    title: 'অভিযোগ ও সাহায্য',
    text: 'কাজে সমস্যা হলে জানান',
    icon: MessageSquareWarning,
  },
];

/** The customer's first page: bookings under way, recent orders and the usual next steps. */
export function CustomerOverview() {
  const name = useMe().data?.name;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={name ? `স্বাগতম, ${name}` : 'স্বাগতম'}
        description="আপনার বুকিং আর অর্ডারের খবর এক জায়গায়।"
        actions={
          <Button asChild variant="action" className="h-10 px-4">
            <Link href="/book">
              <CalendarPlus aria-hidden />
              নতুন বুকিং
            </Link>
          </Button>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ActiveBookings />
        <RecentOrders />
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {SHORTCUTS.map(({ href, title, text, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="group flex h-full items-center gap-3 rounded-lg border bg-card p-4 transition-all outline-none hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-raised focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{title}</span>
                <span className="block text-sm text-muted-foreground">{text}</span>
              </span>
              <ChevronRight
                className="size-4 shrink-0 text-muted-foreground group-hover:text-primary"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ActiveBookings() {
  const list = useBookingList('active');
  const bookings = list.data?.pages[0]?.data.slice(0, BOOKINGS_SHOWN) ?? [];

  return (
    <Panel title="চলমান বুকিং" href="/bookings">
      {list.isPending ? (
        <ul aria-busy className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 2 }, (_, i) => (
            <li key={i} className="h-36 animate-pulse rounded-lg bg-muted" />
          ))}
          <li className="sr-only">বুকিং আনা হচ্ছে…</li>
        </ul>
      ) : list.isError ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          illustration="bookings"
          title="এখন কোনো চলমান বুকিং নেই"
          description="কোনো কাজ করাতে চাইলে বুকিং দিন, মিস্ত্রী ঠিক হলে এখানে দেখবেন।"
          action={
            <Button asChild className="h-10 px-4">
              <Link href="/book">বুকিং দিন</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {bookings.map((booking) => (
            <li key={booking.id}>
              <BookingCard booking={booking} person={booking.worker?.name ?? null} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function RecentOrders() {
  const list = useOrderList(undefined);
  const orders = list.data?.pages[0]?.data.slice(0, ORDERS_SHOWN) ?? [];

  return (
    <Panel title="সাম্প্রতিক অর্ডার" href="/orders">
      {list.isPending ? (
        <ul aria-busy className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="h-14 animate-pulse rounded-md bg-muted" />
          ))}
          <li className="sr-only">অর্ডার আনা হচ্ছে…</li>
        </ul>
      ) : list.isError ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          illustration="orders"
          title="এখনো কোনো অর্ডার নেই"
          description="শপ থেকে কিনলে অর্ডার এখানে দেখবেন।"
        />
      ) : (
        <ul className="-my-2 divide-y">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/orders/${order.id}`}
                className="flex items-center gap-3 rounded-md py-3 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{order.orderNo}</span>
                  <span className="block text-sm text-muted-foreground">
                    {formatDate(order.createdAt)} · {formatTaka(order.total)}
                  </span>
                </span>
                <OrderStatusBadge status={order.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
