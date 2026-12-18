import {
  USER_STATUS_LABELS,
  formatPhoneLocal,
  toBanglaDigits,
  type AdminCustomer,
} from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import { Eye, Phone } from 'lucide-react';

import { RowActionItem, RowActionLink, RowActions } from '@/components/data-table/row-actions';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

const column = createColumnHelper<AdminCustomer>();

export function CustomerStatus({ customer }: { customer: AdminCustomer }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
        customer.status === 'ACTIVE'
          ? 'bg-primary/10 text-primary'
          : 'bg-destructive/10 text-destructive',
      )}
    >
      {USER_STATUS_LABELS[customer.status]}
    </span>
  );
}

export function DetailButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" className="h-9 px-3" onClick={onClick}>
      <Eye aria-hidden />
      বিস্তারিত দেখুন
    </Button>
  );
}

/** The staff's customer table. `onOpen` opens that customer's detail panel. */
export function customerColumns(onOpen: (customer: AdminCustomer) => void) {
  return [
    column.accessor((customer) => customer.name ?? '', {
      id: 'name',
      header: 'গ্রাহক',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => onOpen(row.original)}
          className="flex items-center gap-3 rounded-lg text-left outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Avatar src={row.original.avatarUrl} name={row.original.name ?? ''} className="size-9" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{row.original.name || 'নাম দেওয়া নেই'}</span>
            <span className="text-muted-foreground">{formatPhoneLocal(row.original.phone)}</span>
          </span>
        </button>
      ),
    }),
    column.accessor('bookingCount', {
      header: 'বুকিং',
      meta: { align: 'end' },
      cell: ({ getValue }) => <span className="tabular-nums">{toBanglaDigits(getValue())}</span>,
    }),
    column.accessor('orderCount', {
      header: 'অর্ডার',
      meta: { align: 'end' },
      cell: ({ getValue }) => <span className="tabular-nums">{toBanglaDigits(getValue())}</span>,
    }),
    column.accessor('createdAt', {
      header: 'যোগ দিয়েছেন',
      meta: { wide: true },
      cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDate(getValue())}</span>,
    }),
    column.accessor((customer) => customer.lastLoginAt ?? '', {
      id: 'lastLogin',
      header: 'শেষ লগইন',
      meta: { wide: true },
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {row.original.lastLoginAt ? formatDate(row.original.lastLoginAt) : 'কখনো না'}
        </span>
      ),
    }),
    column.accessor('status', {
      header: 'অবস্থা',
      cell: ({ row }) => <CustomerStatus customer={row.original} />,
    }),
    column.display({
      id: 'reset',
      header: () => <span className="sr-only">কাজ</span>,
      meta: { align: 'end' },
      cell: ({ row }) => (
        <RowActions label={row.original.name ?? row.original.phone}>
          <RowActionItem icon={Eye} onSelect={() => onOpen(row.original)}>
            বিস্তারিত দেখুন
          </RowActionItem>
          <RowActionLink icon={Phone} href={`tel:${row.original.phone}`}>
            কল করুন
          </RowActionLink>
        </RowActions>
      ),
    }),
  ];
}
