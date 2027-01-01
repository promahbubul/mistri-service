import { CONTACT_TOPIC_LABELS, type ContactMessage } from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';

import { formatDateTime } from '@/lib/format';

import { ContactStatusBadge, Sender, StatusActions } from './contact-message-parts';

const column = createColumnHelper<ContactMessage>();

/** The staff's table of contact form messages. */
export const contactMessageColumns = [
  column.accessor('message', {
    header: 'বার্তা',
    enableSorting: false,
    cell: ({ row, getValue }) => (
      <span className="flex max-w-md min-w-56 flex-col gap-1">
        <span className="text-sm font-medium text-primary">
          {CONTACT_TOPIC_LABELS[row.original.topic]}
        </span>
        <span className="whitespace-pre-wrap">{getValue()}</span>
      </span>
    ),
  }),
  column.accessor('name', {
    header: 'কে পাঠিয়েছেন',
    cell: ({ row }) => <Sender message={row.original} />,
  }),
  column.accessor('area', { header: 'এলাকা' }),
  column.accessor('createdAt', {
    header: 'কখন',
    cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDateTime(getValue())}</span>,
  }),
  column.accessor('status', {
    header: 'অবস্থা',
    cell: ({ getValue }) => <ContactStatusBadge status={getValue()} />,
  }),
  column.display({
    id: 'actions',
    header: () => <span className="sr-only">কাজ</span>,
    cell: ({ row }) => <StatusActions message={row.original} />,
  }),
];
