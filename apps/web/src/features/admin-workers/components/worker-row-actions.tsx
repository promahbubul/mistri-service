'use client';

import type { AdminWorker } from '@/contracts';
import { Eye, Phone } from 'lucide-react';
import { useState } from 'react';

import {
  RowActionItem,
  RowActionLink,
  RowActions,
  RowActionSeparator,
} from '@/components/data-table/row-actions';

import { detailHref } from '@/components/ui/detail-dialog';

import { ACTION_TEXT, adminActions, type AdminWorkerAction } from '../actions';

import { WorkerActionDialog } from './status-actions';

const POSITIVE: readonly AdminWorkerAction[] = ['APPROVE', 'REINSTATE'];

/** A worker's row menu: open, call, and the status moves their status allows. */
export function WorkerRowActions({ worker }: { worker: AdminWorker }) {
  const [action, setAction] = useState<AdminWorkerAction | null>(null);
  const actions = adminActions(worker.status);
  // Gone when the worker's status changed meanwhile.
  const open = action !== null && actions.includes(action) ? action : null;

  return (
    <>
      <RowActions label={worker.name ?? worker.phone}>
        <RowActionLink icon={Eye} href={detailHref('/admin/workers', worker.id)}>
          বিস্তারিত দেখুন
        </RowActionLink>
        <RowActionLink icon={Phone} href={`tel:${worker.phone}`}>
          কল করুন
        </RowActionLink>
        {actions.length ? <RowActionSeparator /> : null}
        {actions.map((name) => (
          <RowActionItem
            key={name}
            destructive={!POSITIVE.includes(name)}
            onSelect={() => setAction(name)}
          >
            {ACTION_TEXT[name].button}
          </RowActionItem>
        ))}
      </RowActions>
      <WorkerActionDialog worker={worker} action={open} onClose={() => setAction(null)} />
    </>
  );
}
