'use client';

import {
  WORKER_STATUSES,
  WORKER_STATUS_LABELS,
  formatPhoneLocal,
  type AdminWorker,
  type WorkerStatus,
} from '@mistri/shared';
import { Search, UserSearch, X } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';

import { searchText } from '../actions';
import { useAdminWorkers } from '../hooks';

import { WorkerStatusBadge } from './worker-status-badge';

/** The admin's "মিস্ত্রী": opens on the applications waiting for a decision. */
export function AdminWorkersView() {
  const [status, setStatus] = useState<WorkerStatus | undefined>('PENDING_VERIFICATION');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const list = useAdminWorkers({ status, q });
  const workers = list.data?.pages.flatMap((page) => page.data) ?? [];

  const search = (event: FormEvent) => {
    event.preventDefault();
    const next = searchText(typed);
    setQ(next);
    // Someone looking for a person does not know their status.
    if (next) setStatus(undefined);
  };
  const clear = () => {
    setTyped('');
    setQ(undefined);
  };

  return (
    <div className="flex flex-col gap-4">
      <form role="search" className="flex gap-2 sm:max-w-xl" onSubmit={search}>
        <Input
          type="search"
          aria-label="নাম, ফোন বা মিস্ত্রী আইডি দিয়ে খুঁজুন"
          placeholder="নাম, ফোন বা মিস্ত্রী আইডি"
          className="h-11 flex-1"
          maxLength={100}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            if (event.target.value === '') setQ(undefined);
          }}
        />
        <Button type="submit" size="lg" className="h-11 px-4">
          <Search aria-hidden />
          খুঁজুন
        </Button>
      </form>
      <div role="group" aria-label="কোন মিস্ত্রীদের দেখবেন" className="flex flex-wrap gap-2">
        {WORKER_STATUSES.map((value) => (
          <Chip key={value} selected={status === value} onClick={() => setStatus(value)}>
            {WORKER_STATUS_LABELS[value]}
          </Chip>
        ))}
        <Chip selected={status === undefined} onClick={() => setStatus(undefined)}>
          সব
        </Chip>
      </div>
      {q ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p className="break-all">
            &quot;{q}&quot; দিয়ে খোঁজা হচ্ছে
            {status ? `, শুধু "${WORKER_STATUS_LABELS[status]}"-দের মধ্যে` : ''}
          </p>
          <Button variant="outline" onClick={clear}>
            <X aria-hidden />
            খোঁজা মুছুন
          </Button>
        </div>
      ) : null}

      {list.isPending ? (
        <ul aria-busy className="grid gap-3 xl:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">মিস্ত্রীদের তালিকা আনা হচ্ছে…</li>
        </ul>
      ) : list.isError && workers.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : workers.length === 0 ? (
        <EmptyState
          icon={UserSearch}
          title={
            q
              ? 'কাউকে পাওয়া যায়নি'
              : status === 'PENDING_VERIFICATION'
                ? 'যাচাইয়ের অপেক্ষায় কোনো আবেদন নেই'
                : 'এই তালিকায় কেউ নেই'
          }
          description={q ? 'বানান বা নম্বর মিলিয়ে দেখুন, কিংবা "সব" বেছে খুঁজুন।' : undefined}
        />
      ) : (
        <>
          <ul className="grid gap-3 xl:grid-cols-2">
            {workers.map((worker) => (
              <li key={worker.id}>
                <WorkerRow worker={worker} />
              </li>
            ))}
          </ul>
          {list.isFetchNextPageError ? (
            <ErrorState onRetry={() => void list.fetchNextPage()} />
          ) : list.hasNextPage ? (
            <Button
              variant="outline"
              size="lg"
              className="h-11 self-center px-6"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও দেখুন'}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

function WorkerRow({ worker }: { worker: AdminWorker }) {
  return (
    <Link
      href={`/admin/workers/${worker.id}`}
      className="flex h-full items-start gap-3 rounded-xl border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Avatar src={worker.avatarUrl} name={worker.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h2 className="font-semibold break-words">{worker.name || 'নাম দেওয়া নেই'}</h2>
          <WorkerStatusBadge status={worker.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {worker.workerCode ? `${worker.workerCode} · ` : ''}
          {formatPhoneLocal(worker.phone)}
        </p>
        <p className="text-sm">{worker.skills.map((skill) => skill.nameBn).join(', ')}</p>
        <p className="text-xs text-muted-foreground">আবেদন {formatDate(worker.createdAt)}</p>
      </div>
    </Link>
  );
}
