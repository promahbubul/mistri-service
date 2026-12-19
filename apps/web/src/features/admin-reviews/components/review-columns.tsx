import type { AdminReview } from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import Link from 'next/link';

import { Stars } from '@/features/worker-search/components/stars';
import { formatDate } from '@/lib/format';

import { HideReviewButton, ReviewState } from './review-parts';

const column = createColumnHelper<AdminReview>();
const link = 'font-medium underline-offset-4 hover:text-primary hover:underline';

/** The admin's review table: stars and words, worker, customer, booking, date, state. */
export const reviewColumns = [
  column.accessor('rating', {
    header: 'রেটিং',
    cell: ({ row, getValue }) => (
      <span className="flex max-w-md min-w-48 flex-col gap-1">
        <Stars rating={getValue()} />
        <span className="break-words whitespace-pre-line">
          {row.original.comment ?? <span className="text-muted-foreground">মন্তব্য নেই</span>}
        </span>
      </span>
    ),
  }),
  column.accessor((review) => review.worker.name ?? '', {
    id: 'worker',
    header: 'মিস্ত্রী',
    cell: ({ row }) => (
      <Link href={`/admin/workers/${row.original.worker.id}`} className={link}>
        {row.original.worker.name ?? 'নাম দেওয়া নেই'}
      </Link>
    ),
  }),
  column.accessor((review) => review.customer.name ?? '', {
    id: 'customer',
    header: 'গ্রাহক',
    cell: ({ row }) => (
      <Link href={`/admin/customers/${row.original.customer.id}`} className={link}>
        {row.original.customer.name ?? 'নাম দেওয়া নেই'}
      </Link>
    ),
  }),
  column.accessor('bookingNo', {
    header: 'বুকিং',
    meta: { wide: true },
    cell: ({ row, getValue }) => (
      <Link
        href={`/admin/bookings/${row.original.bookingId}`}
        className="font-mono text-primary hover:underline"
      >
        {getValue()}
      </Link>
    ),
  }),
  column.accessor('createdAt', {
    header: 'তারিখ',
    meta: { wide: true },
    cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDate(getValue())}</span>,
  }),
  column.accessor((review) => (review.hiddenAt ? 1 : 0), {
    id: 'state',
    header: 'অবস্থা',
    cell: ({ row }) => <ReviewState review={row.original} />,
  }),
  column.display({
    id: 'actions',
    header: () => <span className="sr-only">কাজ</span>,
    meta: { align: 'end' },
    cell: ({ row }) => <HideReviewButton review={row.original} />,
  }),
];
