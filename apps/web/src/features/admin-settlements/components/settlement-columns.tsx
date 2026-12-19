import {
  PAYMENT_METHOD_LABELS,
  formatPhoneLocal,
  formatTaka,
  type AdminSettlement,
} from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import Link from 'next/link';

import { formatDateTime } from '@/lib/format';

import { SettlementStatusBadge } from './settlement-parts';

const column = createColumnHelper<AdminSettlement>();

/** The admin's table of payments: who, how much, the TrxID to look for, when, status. */
export const settlementColumns = [
  column.accessor((settlement) => settlement.worker.name ?? '', {
    id: 'worker',
    header: 'মিস্ত্রী',
    cell: ({ row: { original } }) => (
      <span className="flex flex-col items-start">
        <Link href={`/admin/settlements/${original.id}`} className="font-medium hover:text-primary">
          {original.worker.name ?? 'নাম দেওয়া নেই'}
        </Link>
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {original.worker.workerCode ? `${original.worker.workerCode} · ` : ''}
          {formatPhoneLocal(original.worker.phone)}
        </span>
      </span>
    ),
  }),
  column.accessor('amount', {
    header: 'টাকা',
    meta: { align: 'end' },
    cell: ({ getValue }) => (
      <span className="font-semibold whitespace-nowrap">{formatTaka(getValue())}</span>
    ),
  }),
  column.accessor('trxId', {
    header: 'TrxID',
    enableSorting: false,
    cell: ({ row, getValue }) => (
      <span className="flex flex-col">
        <span className="font-mono break-all">{getValue()}</span>
        <span className="text-xs text-muted-foreground">
          {PAYMENT_METHOD_LABELS[row.original.method]}
        </span>
      </span>
    ),
  }),
  column.accessor('createdAt', {
    header: 'পাঠানোর সময়',
    meta: { wide: true },
    cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDateTime(getValue())}</span>,
  }),
  column.accessor('status', {
    header: 'অবস্থা',
    cell: ({ getValue }) => <SettlementStatusBadge status={getValue()} />,
  }),
];
