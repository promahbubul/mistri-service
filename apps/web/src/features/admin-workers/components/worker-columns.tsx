import { formatPhoneLocal, toBanglaDigits, type AdminWorker } from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import { Star } from 'lucide-react';
import Link from 'next/link';

import { Avatar } from '@/components/ui/avatar';
import { detailHref } from '@/components/ui/detail-dialog';
import { formatDate } from '@/lib/format';

import { WorkerStatusBadge } from './worker-status-badge';

import { WorkerRowActions } from './worker-row-actions';

const column = createColumnHelper<AdminWorker>();

/** The admin's worker table: who, code, phone, skills, rating, jobs, applied, status. */
export const workerColumns = [
  column.accessor((worker) => worker.name ?? '', {
    id: 'name',
    header: 'মিস্ত্রী',
    cell: ({ row }) => (
      <Link
        scroll={false}
        href={detailHref('/admin/workers', row.original.id)}
        className="flex items-center gap-3 font-medium hover:text-primary"
      >
        <Avatar src={row.original.avatarUrl} name={row.original.name} className="size-9" />
        <span className="flex flex-col">
          {row.original.name || 'নাম দেওয়া নেই'}
          <span className="text-xs font-normal text-muted-foreground">
            {formatPhoneLocal(row.original.phone)}
          </span>
        </span>
      </Link>
    ),
  }),
  column.accessor((worker) => worker.workerCode ?? '', {
    id: 'code',
    header: 'আইডি',
    cell: ({ getValue }) =>
      getValue() ? (
        <span className="font-mono">{getValue()}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  }),
  column.accessor((worker) => worker.skills.map((skill) => skill.nameBn).join(', '), {
    id: 'skills',
    header: 'দক্ষতা',
    enableSorting: false,
  }),
  column.accessor('avgRating', {
    header: 'রেটিং',
    meta: { align: 'end', wide: true },
    cell: ({ row }) =>
      row.original.ratingCount > 0 ? (
        <span className="inline-flex items-center gap-1">
          <Star className="size-3.5 fill-highlight text-highlight" aria-hidden />
          {toBanglaDigits(row.original.avgRating.toFixed(1))}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  }),
  column.accessor('totalJobs', {
    header: 'কাজ',
    meta: { align: 'end', wide: true },
    cell: ({ getValue }) => toBanglaDigits(getValue()),
  }),
  column.accessor('createdAt', {
    header: 'আবেদন',
    meta: { wide: true },
    cell: ({ getValue }) => <span className="whitespace-nowrap">{formatDate(getValue())}</span>,
  }),
  column.accessor('status', {
    header: 'অবস্থা',
    cell: ({ getValue }) => <WorkerStatusBadge status={getValue()} />,
  }),
  column.display({
    id: 'actions',
    header: () => <span className="sr-only">কাজ</span>,
    meta: { align: 'end' },
    cell: ({ row }) => <WorkerRowActions worker={row.original} />,
  }),
];
