'use client';

import {
  canReviewOrderPayment,
  DELIVERY_METHOD_LABELS,
  DELIVERY_METHODS,
  formatPhoneLocal,
  formatTaka,
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUSES,
  type AdminOrder,
  type DeliveryMethod,
  type OrderStatus,
  type PaymentStatus,
} from '@mistri/shared';
import { PackageSearch, Search } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Choices, type Choice } from '@/features/bookings/components/choices';
import { OrderStatusBadge } from '@/features/shop/components/order-status-badge';
import { itemsText, paymentText } from '@/features/shop/orders';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { searchText } from '../actions';
import type { AdminOrderFilter } from '../api';
import { useAdminOrders } from '../hooks';

const SEARCH_MAX_LENGTH = 30;
const ALL: AdminOrderFilter = {
  status: undefined,
  paymentStatus: undefined,
  deliveryMethod: undefined,
  q: undefined,
};
const STATUS_CHOICES: readonly Choice<OrderStatus>[] = [
  ...ORDER_STATUSES.map((value) => [value, ORDER_STATUS_LABELS[value]] as const),
  [undefined, 'সব'],
];
const PAYMENT_CHOICES: readonly Choice<PaymentStatus>[] = [
  [undefined, 'সব'],
  ...PAYMENT_STATUSES.map((value) => [value, PAYMENT_STATUS_LABELS[value]] as const),
];
const DELIVERY_CHOICES: readonly Choice<DeliveryMethod>[] = [
  [undefined, 'সব'],
  ...DELIVERY_METHODS.map((value) => [value, DELIVERY_METHOD_LABELS[value]] as const),
];

/** The admin's "অর্ডার": opens on the new ones, which wait for a decision. */
export function AdminOrdersView() {
  const [filter, setFilter] = useState<AdminOrderFilter>({ ...ALL, status: 'PLACED' });
  const [typed, setTyped] = useState('');
  const list = useAdminOrders(filter);
  const orders = list.data?.pages.flatMap((page) => page.data) ?? [];
  const onlyNew = filter.status === 'PLACED' && !filter.paymentStatus && !filter.deliveryMethod;
  const filtered = Object.values(filter).some((value) => value !== undefined);
  const change = (next: Partial<AdminOrderFilter>) =>
    setFilter((current) => ({ ...current, ...next }));

  const search = (event: FormEvent) => {
    event.preventDefault();
    const q = searchText(typed);
    // Someone with a number in hand does not know the order's status.
    if (q) setFilter({ ...ALL, q });
    else change({ q });
  };

  return (
    <div className="flex flex-col gap-4">
      <form role="search" className="flex gap-2 sm:max-w-xl" onSubmit={search}>
        <Input
          type="search"
          aria-label="অর্ডার নম্বর বা TrxID দিয়ে খুঁজুন"
          placeholder="পুরো অর্ডার নম্বর বা TrxID"
          autoComplete="off"
          className="h-11 flex-1"
          maxLength={SEARCH_MAX_LENGTH}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            if (event.target.value === '') change({ q: undefined });
          }}
        />
        <Button type="submit" size="lg" className="h-11 px-4">
          <Search aria-hidden />
          খুঁজুন
        </Button>
      </form>
      <div className="flex flex-col gap-2">
        <Choices
          label="অবস্থা"
          choices={STATUS_CHOICES}
          value={filter.status}
          onChange={(status) => change({ status })}
        />
        <Choices
          label="টাকা"
          choices={PAYMENT_CHOICES}
          value={filter.paymentStatus}
          onChange={(paymentStatus) => change({ paymentStatus })}
        />
        <Choices
          label="নেওয়া"
          choices={DELIVERY_CHOICES}
          value={filter.deliveryMethod}
          onChange={(deliveryMethod) => change({ deliveryMethod })}
        />
      </div>

      {list.isPending ? (
        <ul aria-busy className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">অর্ডারের তালিকা আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && orders.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title={
            filter.q
              ? 'এই নম্বরে কোনো অর্ডার নেই'
              : onlyNew
                ? 'নতুন কোনো অর্ডার নেই'
                : filtered
                  ? 'এমন কোনো অর্ডার নেই'
                  : 'শপে এখনো কোনো অর্ডার আসেনি'
          }
          description={
            filter.q ? 'পুরো অর্ডার নম্বর লিখুন, যেমন O26-000123, কিংবা TrxID-এর প্রথম অংশ।' : undefined
          }
          action={
            filtered ? (
              <Button
                variant="outline"
                className="h-11 px-5"
                onClick={() => {
                  setTyped('');
                  setFilter(ALL);
                }}
              >
                সব অর্ডার দেখুন
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ul className="grid gap-3 xl:grid-cols-2">
            {orders.map((order) => (
              <li key={order.id}>
                <OrderRow order={order} />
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

function OrderRow({ order }: { order: AdminOrder }) {
  const review = canReviewOrderPayment(order);
  return (
    <Link
      href={`/admin/orders/${order.id}`}
      className={cn(
        'flex h-full flex-col gap-1.5 rounded-xl border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50',
        review && 'border-action',
      )}
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{order.orderNo}</span>
        <OrderStatusBadge status={order.status} />
      </span>
      <span>{itemsText(order.items)}</span>
      <span className="text-sm text-muted-foreground">
        {order.buyer.name ?? 'নাম নেই'} · {formatPhoneLocal(order.phone)}
      </span>
      <span className="text-sm text-muted-foreground">
        {order.deliveryMethod === 'HOME_DELIVERY'
          ? `বাসায় পৌঁছাতে হবে${order.area ? `, ${order.area.nameBn}` : ''}`
          : 'দোকান থেকে নেবেন'}{' '}
        · {formatDateTime(order.createdAt)}
      </span>
      {review ? (
        <span className="w-fit rounded-full bg-action/15 px-2.5 py-0.5 text-sm font-semibold">
          টাকা যাচাই বাকি
        </span>
      ) : null}
      <span className="mt-auto flex items-center justify-between gap-2 pt-1 text-sm">
        <span className="text-muted-foreground">{paymentText(order)}</span>
        <span className="text-base font-semibold text-primary">{formatTaka(order.total)}</span>
      </span>
    </Link>
  );
}
