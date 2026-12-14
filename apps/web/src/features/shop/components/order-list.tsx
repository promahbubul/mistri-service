'use client';

import {
  canResubmitOrderPayment,
  formatTaka,
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
} from '@/contracts';
import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useOrderList } from '../hooks';
import { itemsText, paymentText } from '../orders';

import { OrderStatusBadge } from './order-status-badge';
import { ProductImage } from './product-image';

/** The caller's shop orders, newest first; "আরও দেখুন" loads the next page. */
export function OrderList() {
  const [status, setStatus] = useState<OrderStatus | undefined>(undefined);
  const list = useOrderList(status);
  const orders = list.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="কোন অর্ডার দেখবেন" className="flex flex-wrap gap-2">
        <Chip selected={status === undefined} onClick={() => setStatus(undefined)}>
          সব
        </Chip>
        {ORDER_STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setStatus(value)}>
            {ORDER_STATUS_LABELS[value]}
          </Chip>
        ))}
      </div>

      {list.isPending ? (
        <ul aria-busy className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">অর্ডার আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && orders.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          illustration="orders"
          title={status ? 'এই অবস্থায় কোনো অর্ডার নেই' : 'এখনো কোনো অর্ডার নেই'}
          description={status ? undefined : 'শপ থেকে জিনিস কিনলে অর্ডার এখানে দেখতে পাবেন।'}
          action={
            status ? undefined : (
              <Button asChild className="h-11 px-5">
                <Link href="/shop">শপ দেখুন</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
            {orders.map((order) => (
              <li key={order.id}>
                <OrderCard order={order} />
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

function OrderCard({ order }: { order: Order }) {
  const rejected = canResubmitOrderPayment(order);
  return (
    <Link
      href={`/orders/${order.id}`}
      className={cn(
        'flex h-full flex-col gap-2 rounded-xl border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50',
        rejected && 'border-destructive',
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold">{order.orderNo}</span>
        <OrderStatusBadge status={order.status} />
      </span>
      <span className="flex gap-3">
        <ProductImage
          src={order.items[0]?.imageUrl ?? undefined}
          alt=""
          className="size-14 shrink-0 rounded-lg"
        />
        <span className="flex min-w-0 flex-col">
          <span>{itemsText(order.items)}</span>
          <span className="text-sm text-muted-foreground">{formatDate(order.createdAt)}</span>
        </span>
      </span>
      {rejected ? (
        <span className="text-sm font-medium text-destructive">
          টাকা মেলেনি, TrxID আবার দিতে হবে
        </span>
      ) : null}
      <span className="mt-auto flex items-center justify-between gap-2 pt-1 text-sm">
        <span className="text-muted-foreground">{paymentText(order)}</span>
        <span className="text-base font-semibold text-primary">{formatTaka(order.total)}</span>
      </span>
    </Link>
  );
}
