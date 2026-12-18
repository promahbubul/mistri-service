'use client';

import {
  SKILL_GROUPS,
  SKILL_GROUP_LABELS,
  WORKER_STATUSES,
  WORKER_STATUS_LABELS,
  formatPhoneLocal,
  type AdminWorker,
  type SkillGroup,
  type WorkerStatus,
} from '@/contracts';
import { UserSearch } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { FilterBar, StatusTabs } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { Avatar } from '@/components/ui/avatar';
import { DetailDialog, detailHref } from '@/components/ui/detail-dialog';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';
import { formatDate } from '@/lib/format';

import { searchText } from '../actions';
import { useAdminWorkers } from '../hooks';

import { AdminWorkerDetail } from './admin-worker-detail';
import { workerColumns } from './worker-columns';
import { WorkerStatusBadge } from './worker-status-badge';

/** The admin's "মিস্ত্রী": opens on the applications waiting for a decision. */
export function AdminWorkersView() {
  const [status, setStatus] = useState<WorkerStatus | undefined>('PENDING_VERIFICATION');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const [group, setGroup] = useState<SkillGroup>();
  const [pageSize, setPageSize] = usePageSize();
  const list = useAdminWorkers({ status, group, q }, pageSize);
  const pager = usePager(list, [{ status, group, q }, pageSize]);
  const workers = pager.rows;

  const search = (next: string | undefined) => {
    setQ(next);
    // Someone looking for a person does not know their status.
    if (next) setStatus(undefined);
  };
  const clear = () => {
    setTyped('');
    setQ(undefined);
    setGroup(undefined);
  };

  return (
    <div className="flex flex-col gap-4">
      <DetailDialog title="মিস্ত্রীর বিস্তারিত" pageHref={(id) => `/admin/workers/${id}`}>
        {(id) => <AdminWorkerDetail key={id} id={id} inDialog />}
      </DetailDialog>
      <StatusTabs
        label="কোন মিস্ত্রীদের দেখবেন"
        value={status}
        options={WORKER_STATUSES.map((value) => [value, WORKER_STATUS_LABELS[value]] as const)}
        onChange={setStatus}
      />
      <FilterBar onClear={q || group ? clear : undefined}>
        <SearchBox
          label="নাম, ফোন বা মিস্ত্রী আইডি দিয়ে খুঁজুন"
          placeholder="নাম, ফোন বা মিস্ত্রী আইডি"
          maxLength={100}
          normalize={searchText}
          value={typed}
          onValueChange={setTyped}
          onSearch={search}
        />
        <select
          aria-label="মিস্ত্রী না ইঞ্জিনিয়ার"
          className="h-10 rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          value={group ?? ''}
          onChange={(event) => setGroup(SKILL_GROUPS.find((value) => value === event.target.value))}
        >
          <option value="">মিস্ত্রী ও ইঞ্জিনিয়ার</option>
          {SKILL_GROUPS.map((value) => (
            <option key={value} value={value}>
              শুধু {SKILL_GROUP_LABELS[value]}
            </option>
          ))}
        </select>
      </FilterBar>

      {list.isPending ? (
        <DataTableSkeleton />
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
          <DataTable
            label="মিস্ত্রী"
            columns={workerColumns}
            data={workers}
            getRowId={(worker) => worker.id}
            rowHref={(worker) => detailHref('/admin/workers', worker.id)}
            renderCard={(worker) => <WorkerRow worker={worker} />}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}

function WorkerRow({ worker }: { worker: AdminWorker }) {
  return (
    <Link
      scroll={false}
      href={detailHref('/admin/workers', worker.id)}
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
