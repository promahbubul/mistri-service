import { canReviewOrderPayment, formatPhoneLocal, formatTaka, type AdminOrder } from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import { detailHref } from '@/components/ui/detail-dialog';
import Link from 'next/link';

import { OrderStatusBadge } from '@/features/shop/components/order-status-badge';
import { itemsText, paymentText } from '@/features/shop/orders';
import { formatDateTime } from '@/lib/format';

import { OrderRowActions } from './order-row-actions';

const column = createColumnHelper<AdminOrder>();

/** The admin's order table: number, what, who, how it travels, when, money, status. */
export const orderColumns = [
  column.accessor('orderNo', {
    header: 'অর্ডার',
    cell: ({ row }) => (
      <Link
        scroll={false}
        href={detailHref('/admin/orders', row.original.id)}
        className="font-mono font-medium whitespace-nowrap hover:text-primary"
      >
        {row.original.orderNo}
      </Link>
    ),
  }),
  column.accessor((order) => itemsText(order.items), {
    id: 'items',
    header: 'পণ্য',
    enableSorting: false,
  }),
  column.accessor((order) => order.buyer.name ?? '', {
    id: 'buyer',
    header: 'ক্রেতা',
    cell: ({ row }) => (
      <span className="flex flex-col">
        {row.original.buyer.name ?? 'নাম নেই'}
        <span className="text-xs text-muted-foreground">
          {formatPhoneLocal(row.original.phone)}
        </span>
      </span>
    ),
  }),
  column.accessor('deliveryMethod', {
    header: 'নেওয়া',
    meta: { wide: true },
    cell: ({ row }) =>
      row.original.deliveryMethod === 'HOME_DELIVERY'
        ? `বাসায়${row.original.area ? `, ${row.original.area.nameBn}` : ''}`
        : 'দোকান থেকে',
  }),
  column.accessor('createdAt', {
    header: 'সময়',
    meta: { wide: true },
    cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDateTime(getValue())}</span>,
  }),
  column.accessor('total', {
    header: 'মোট',
    meta: { align: 'end' },
    cell: ({ row }) => (
      <span className="flex flex-col items-end">
        <span className="font-semibold whitespace-nowrap text-primary">
          {formatTaka(row.original.total)}
        </span>
        <span className="text-xs text-muted-foreground">{paymentText(row.original)}</span>
      </span>
    ),
  }),
  column.accessor('status', {
    header: 'অবস্থা',
    cell: ({ row }) => (
      <span className="flex flex-col items-start gap-1">
        <OrderStatusBadge status={row.original.status} />
        {canReviewOrderPayment(row.original) ? (
          <span className="rounded-full bg-action/15 px-2 py-0.5 text-xs font-semibold whitespace-nowrap">
            টাকা যাচাই বাকি
          </span>
        ) : null}
      </span>
    ),
  }),
  column.display({
    id: 'actions',
    header: () => <span className="sr-only">কাজ</span>,
    meta: { align: 'end' },
    cell: ({ row }) => <OrderRowActions order={row.original} />,
  }),
];
