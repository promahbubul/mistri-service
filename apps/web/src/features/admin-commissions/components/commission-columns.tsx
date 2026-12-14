import {
  canWaiveCommission,
  formatPhoneLocal,
  formatTaka,
  type AdminCommission,
} from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import { Filter } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { CommissionStatusBadge } from '@/features/commissions/components/commission-status-badge';
import { formatRate } from '@/features/commissions/format';
import { formatDate } from '@/lib/format';

import { WaiveForm } from './waive-form';

const column = createColumnHelper<AdminCommission>();

/**
 * The admin's commission table. `onWorker` narrows the list to one worker; leave it out once
 * the list is narrowed.
 */
export function commissionColumns(onWorker?: (worker: AdminCommission['worker']) => void) {
  return [
    column.accessor((commission) => commission.worker.name ?? '', {
      id: 'worker',
      header: 'মিস্ত্রী',
      cell: ({ row }) => {
        const { worker } = row.original;
        return (
          <span className="flex flex-col items-start">
            <span className="font-medium">{worker.name ?? 'নাম দেওয়া নেই'}</span>
            <span className="text-xs text-muted-foreground">
              {worker.workerCode ? `${worker.workerCode} · ` : ''}
              <a href={`tel:${worker.phone}`} className="underline-offset-4 hover:underline">
                {formatPhoneLocal(worker.phone)}
              </a>
            </span>
            {onWorker ? (
              <Button
                variant="link"
                className="h-auto p-0 text-xs"
                aria-label={`${worker.name ?? formatPhoneLocal(worker.phone)}-এর সব কমিশন দেখুন`}
                onClick={() => onWorker(worker)}
              >
                <Filter aria-hidden />
                সব কমিশন
              </Button>
            ) : null}
          </span>
        );
      },
    }),
    column.accessor('bookingNo', {
      header: 'বুকিং',
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span className="font-mono">{row.original.bookingNo}</span>
          <span className="text-xs text-muted-foreground">{row.original.skill.nameBn}</span>
        </span>
      ),
    }),
    column.accessor('confirmedAt', {
      header: 'তারিখ',
      meta: { wide: true },
      cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDate(getValue())}</span>,
    }),
    column.accessor('baseAmount', {
      header: 'বিল × হার',
      meta: { align: 'end', wide: true },
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {formatTaka(row.original.baseAmount)} × {formatRate(row.original.rateBps)}
        </span>
      ),
    }),
    column.accessor('amount', {
      header: 'কমিশন',
      meta: { align: 'end' },
      cell: ({ getValue }) => (
        <span className="font-semibold whitespace-nowrap">{formatTaka(getValue())}</span>
      ),
    }),
    column.accessor('status', {
      header: 'অবস্থা',
      cell: ({ row }) => (
        <span className="flex flex-col items-start gap-1">
          <CommissionStatusBadge commission={row.original} />
          {row.original.status === 'DUE' && row.original.settlementStatus === 'REJECTED' ? (
            <span className="text-xs text-destructive">আগের পরিশোধ প্রত্যাখ্যাত</span>
          ) : null}
        </span>
      ),
    }),
    column.display({
      id: 'actions',
      header: () => <span className="sr-only">কাজ</span>,
      meta: { align: 'end' },
      cell: ({ row }) =>
        canWaiveCommission(row.original) ? <WaiveForm commission={row.original} /> : null,
    }),
  ];
}
