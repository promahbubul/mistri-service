import { ROLE_LABELS, formatPhoneLocal, type AdminComplaint } from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import Link from 'next/link';

import { ComplaintStatusBadge } from '@/features/complaints/components/complaint-parts';
import { formatDateTime } from '@/lib/format';

const column = createColumnHelper<AdminComplaint>();

function Party({ person }: { person: AdminComplaint['raisedBy'] }) {
  return (
    <span className="flex flex-col">
      {person.name ?? 'নাম দেওয়া নেই'}
      <span className="text-xs whitespace-nowrap text-muted-foreground">
        {ROLE_LABELS[person.role]} · {formatPhoneLocal(person.phone)}
      </span>
    </span>
  );
}

/** The staff's complaint table: what, who against whom, which booking, when, status. */
export const complaintColumns = [
  column.accessor('description', {
    header: 'অভিযোগ',
    enableSorting: false,
    cell: ({ row, getValue }) => (
      <Link
        href={`/admin/complaints/${row.original.id}`}
        className="line-clamp-2 max-w-md min-w-48 font-medium hover:text-primary"
      >
        {getValue()}
      </Link>
    ),
  }),
  column.accessor((complaint) => complaint.raisedBy.name ?? '', {
    id: 'raisedBy',
    header: 'কে করেছেন',
    cell: ({ row }) => <Party person={row.original.raisedBy} />,
  }),
  column.accessor((complaint) => complaint.against?.name ?? '', {
    id: 'against',
    header: 'কার বিরুদ্ধে',
    cell: ({ row }) =>
      row.original.against ? (
        <Party person={row.original.against} />
      ) : (
        <span className="text-muted-foreground">কেউ না</span>
      ),
  }),
  column.accessor((complaint) => complaint.booking?.bookingNo ?? '', {
    id: 'booking',
    header: 'বুকিং',
    meta: { wide: true },
    cell: ({ row: { original } }) =>
      original.booking ? (
        <Link
          href={`/admin/bookings/${original.booking.id}`}
          className="font-mono whitespace-nowrap text-primary hover:underline"
        >
          {original.booking.bookingNo}
        </Link>
      ) : (
        <span className="text-muted-foreground">নেই</span>
      ),
  }),
  column.accessor('createdAt', {
    header: 'সময়',
    meta: { wide: true },
    cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDateTime(getValue())}</span>,
  }),
  column.accessor('status', {
    header: 'অবস্থা',
    cell: ({ getValue }) => <ComplaintStatusBadge status={getValue()} />,
  }),
];
