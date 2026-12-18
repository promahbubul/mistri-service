import { formatTaka, type BookingSummary } from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import { detailHref } from '@/components/ui/detail-dialog';
import Link from 'next/link';

import { BookingStatusBadge } from '@/features/bookings/components/status-badge';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { formatDateTime } from '@/lib/format';

import { BookingRowActions } from './booking-row-actions';

const column = createColumnHelper<BookingSummary>();

/** The admin's booking table: number, work, when, where, worker, bill, status. */
export const bookingColumns = [
  column.accessor('bookingNo', {
    header: 'বুকিং নম্বর',
    cell: ({ row, getValue }) => (
      <Link
        scroll={false}
        href={detailHref('/admin/bookings', row.original.id)}
        className="font-mono font-medium text-primary hover:underline"
      >
        {getValue()}
      </Link>
    ),
  }),
  column.accessor((booking) => booking.skill.nameBn, {
    id: 'skill',
    header: 'কাজ',
    cell: ({ row, getValue }) => (
      <span className="flex items-center gap-2 font-medium">
        <SkillIcon name={row.original.skill.icon} className="size-4 text-primary" />
        {getValue()}
      </span>
    ),
  }),
  column.accessor('scheduledAt', {
    header: 'কাজের সময়',
    cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDateTime(getValue())}</span>,
  }),
  column.accessor((booking) => booking.area.nameBn, { id: 'area', header: 'এলাকা' }),
  column.accessor((booking) => booking.worker?.name ?? '', {
    id: 'worker',
    header: 'মিস্ত্রী',
    meta: { wide: true },
    cell: ({ getValue }) =>
      getValue() || <span className="text-muted-foreground">এখনো ঠিক হয়নি</span>,
  }),
  column.accessor((booking) => booking.finalAmount ?? -1, {
    id: 'bill',
    header: 'বিল',
    meta: { align: 'end', wide: true },
    cell: ({ row }) =>
      row.original.finalAmount === null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="font-semibold">{formatTaka(row.original.finalAmount)}</span>
      ),
  }),
  column.accessor('status', {
    header: 'অবস্থা',
    cell: ({ getValue }) => <BookingStatusBadge status={getValue()} />,
  }),
  column.display({
    id: 'actions',
    header: () => <span className="sr-only">কাজ</span>,
    meta: { align: 'end' },
    cell: ({ row }) => <BookingRowActions booking={row.original} />,
  }),
];
