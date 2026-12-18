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
} from '@/contracts';
import { PackageSearch } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { FilterBar, FilterSelect, StatusTabs } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { Button } from '@/components/ui/button';
import { DetailDialog, detailHref } from '@/components/ui/detail-dialog';
import { OrderStatusBadge } from '@/features/shop/components/order-status-badge';
import { itemsText, paymentText } from '@/features/shop/orders';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { searchText } from '../actions';
import type { AdminOrderFilter } from '../api';
import { useAdminOrders } from '../hooks';

import { AdminOrderDetail } from './admin-order-detail';
import { orderColumns } from './order-columns';

const SEARCH_MAX_LENGTH = 30;
const ALL: AdminOrderFilter = {
  status: undefined,
  paymentStatus: undefined,
  deliveryMethod: undefined,
  q: undefined,
};

/** The admin's "অর্ডার": opens on the new ones, which wait for a decision. */
export function AdminOrdersView() {
  const [filter, setFilter] = useState<AdminOrderFilter>({ ...ALL, status: 'PLACED' });
  const [typed, setTyped] = useState('');
  const [pageSize, setPageSize] = usePageSize();
  const list = useAdminOrders(filter, pageSize);
  const pager = usePager(list, [filter, pageSize]);
  const orders = pager.rows;
  const onlyNew = filter.status === 'PLACED' && !filter.paymentStatus && !filter.deliveryMethod;
  const filtered = Object.values(filter).some((value) => value !== undefined);
  const change = (next: Partial<AdminOrderFilter>) =>
    setFilter((current) => ({ ...current, ...next }));

  const search = (q: string | undefined) => {
    // Someone with a number in hand does not know the order's status.
    if (q) setFilter({ ...ALL, q });
    else change({ q });
  };

  return (
    <div className="flex flex-col gap-4">
      <DetailDialog title="অর্ডারের বিস্তারিত" pageHref={(id) => `/admin/orders/${id}`}>
        {(id) => <AdminOrderDetail key={id} id={id} inDialog />}
      </DetailDialog>
      <StatusTabs
        label="অর্ডারের অবস্থা"
        value={filter.status}
        options={ORDER_STATUSES.map((value) => [value, ORDER_STATUS_LABELS[value]] as const)}
        onChange={(status) => change({ status })}
      />
      <FilterBar
        onClear={
          filter.q || filter.paymentStatus || filter.deliveryMethod
            ? () => {
                setTyped('');
                change({ q: undefined, paymentStatus: undefined, deliveryMethod: undefined });
              }
            : undefined
        }
      >
        <SearchBox
          label="অর্ডার নম্বর বা TrxID দিয়ে খুঁজুন"
          placeholder="পুরো অর্ডার নম্বর বা TrxID"
          maxLength={SEARCH_MAX_LENGTH}
          normalize={searchText}
          value={typed}
          onValueChange={setTyped}
          onSearch={search}
        />
        <FilterSelect
          label="টাকা"
          value={filter.paymentStatus}
          options={PAYMENT_STATUSES.map((value) => [value, PAYMENT_STATUS_LABELS[value]] as const)}
          onChange={(paymentStatus) => change({ paymentStatus })}
        />
        <FilterSelect
          label="নেওয়া"
          value={filter.deliveryMethod}
          options={DELIVERY_METHODS.map((value) => [value, DELIVERY_METHOD_LABELS[value]] as const)}
          onChange={(deliveryMethod) => change({ deliveryMethod })}
        />
      </FilterBar>

      {list.isPending ? (
        <DataTableSkeleton />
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
          <DataTable
            label="অর্ডার"
            columns={orderColumns}
            data={orders}
            getRowId={(order) => String(order.id)}
            rowHref={(order) => detailHref('/admin/orders', order.id)}
            renderCard={(order) => <OrderRow order={order} />}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

function OrderRow({ order }: { order: AdminOrder }) {
  const review = canReviewOrderPayment(order);
  return (
    <Link
      scroll={false}
      href={detailHref('/admin/orders', order.id)}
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
