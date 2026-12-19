'use client';

import { formatPhoneLocal, toBanglaDigits, type AdminWorker } from '@/contracts';
import { ArrowLeft, Pencil, Phone, UserX } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { DetailColumns } from '@/components/layout/detail-sheet';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  PersonBookings,
  PersonCommissions,
  PersonComplaints,
} from '@/features/admin-people/components/activity';
import { ResetPasswordCard } from '@/features/admin-users/components/reset-password-card';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { PortfolioSection } from '@/features/worker-profile/components/portfolio-section';
import { AvailabilityBadge } from '@/features/worker-search/components/availability-badge';
import { EngineerInfo } from '@/features/worker-search/components/engineer-info';
import { dailyRateText, experienceText, ratingText } from '@/features/worker-search/format';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatDateTime } from '@/lib/format';

import { useAdminWorker, useUpdateAdminWorker } from '../hooks';

import { CertificatePanel } from './certificate-panel';
import { NidPanel } from './nid-panel';
import { StatusActions } from './status-actions';
import { WorkerForm } from './worker-form';
import { WorkerStatusBadge } from './worker-status-badge';

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function AdminWorkerDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminWorkerDetail key={id} id={id} />;
}

/** Everything the staff need to decide on one worker, and to edit them. */
export function AdminWorkerDetail({ id }: { id: string }) {
  const query = useAdminWorker(id);
  const worker = query.data;
  const [editing, setEditing] = useState(false);

  return (
    <div className="flex w-full flex-col gap-4">
      <Link
        href="/admin/workers"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        সব মিস্ত্রী
      </Link>
      {worker ? (
        <DetailColumns
          main={
            <>
              <Header worker={worker} onEdit={editing ? undefined : () => setEditing(true)} />
              {editing ? (
                <EditWorker worker={worker} onClose={() => setEditing(false)} />
              ) : (
                <Details worker={worker} />
              )}
              <PortfolioSection items={worker.portfolio} workerId={worker.id} />
              <PersonBookings title="কাজ" workerId={worker.id} />
              <PersonCommissions workerId={worker.id} />
              <PersonComplaints userId={worker.userId} />
            </>
          }
          side={
            <>
              <NidPanel workerId={worker.id} workerName={worker.name} />
              {worker.engineer ? <CertificatePanel workerId={worker.id} /> : null}
              <ResetPasswordCard userId={worker.userId} name={worker.name} phone={worker.phone} />
            </>
          }
        />
      ) : query.isError ? (
        // A malformed id in the address is a 400 from the api.
        [400, 404].includes(toApiError(query.error).status) ? (
          <EmptyState icon={UserX} title="এই মিস্ত্রীকে পাওয়া যায়নি" />
        ) : (
          <ErrorState
            message={toApiError(query.error).message}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
          />
        )
      ) : (
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">মিস্ত্রীর তথ্য আনা হচ্ছে…</span>
        </div>
      )}
    </div>
  );
}

function EditWorker({ worker, onClose }: { worker: AdminWorker; onClose: () => void }) {
  const update = useUpdateAdminWorker();
  return (
    <WorkerForm
      worker={worker}
      pending={update.isPending}
      onCancel={onClose}
      onSave={(body, callbacks) => update.mutate({ id: worker.id, body }, callbacks)}
      onDone={() => {
        toast.success('মিস্ত্রীর তথ্য সংরক্ষণ হয়েছে');
        onClose();
      }}
    />
  );
}

function Header({ worker, onEdit }: { worker: AdminWorker; onEdit?: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-start gap-4">
          <Avatar src={worker.avatarUrl} name={worker.name} className="size-20 text-2xl" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h1 className="text-2xl font-bold break-words">{worker.name || 'নাম দেওয়া নেই'}</h1>
            <div className="flex flex-wrap items-center gap-2">
              <WorkerStatusBadge status={worker.status} />
              {worker.status === 'APPROVED' ? (
                <AvailabilityBadge availability={worker.availability} />
              ) : null}
            </div>
            <a
              href={`tel:${worker.phone}`}
              className="flex w-fit items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline"
            >
              <Phone className="size-4" aria-hidden />
              {formatPhoneLocal(worker.phone)}
            </a>
          </div>
        </div>
        {worker.status === 'REJECTED' && worker.rejectionReason ? (
          <p className="rounded-lg bg-destructive/10 p-3 break-words">
            <span className="font-semibold">প্রত্যাখ্যানের কারণ:</span> {worker.rejectionReason}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {onEdit ? (
            <Button variant="outline" className="h-11 px-4" onClick={onEdit}>
              <Pencil className="size-4" aria-hidden />
              তথ্য বদলান
            </Button>
          ) : null}
          <StatusActions worker={worker} />
        </div>
      </CardContent>
    </Card>
  );
}

function Details({ worker }: { worker: AdminWorker }) {
  const names = (items: readonly { nameBn: string }[]) =>
    items.map((item) => item.nameBn).join(', ') || 'দেওয়া নেই';
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">আবেদনের তথ্য</h2>
        <dl className="grid gap-3 break-words sm:grid-cols-2">
          <DetailRow label="কাজের বিভাগ" value={names(worker.skills)} />
          <DetailRow label="কাজের এলাকা" value={names(worker.areas)} />
          <DetailRow label="অভিজ্ঞতা" value={experienceText(worker.experienceYears)} />
          <DetailRow
            label="দৈনিক মজুরি"
            value={dailyRateText(worker.dailyRate) ?? 'আলোচনা সাপেক্ষে'}
          />
          <DetailRow label="আবেদনের সময়" value={formatDateTime(worker.createdAt)} />
          {worker.workerCode ? <DetailRow label="মিস্ত্রী আইডি" value={worker.workerCode} /> : null}
          {worker.approvedAt ? (
            <DetailRow label="অনুমোদনের তারিখ" value={formatDate(worker.approvedAt)} />
          ) : null}
          {worker.approvedAt ? (
            <DetailRow
              label="কাজ ও রেটিং"
              value={`${toBanglaDigits(worker.totalJobs)}টি কাজ · রেটিং ${ratingText(worker.avgRating, worker.ratingCount)}`}
            />
          ) : null}
          {worker.training ? (
            <DetailRow label="প্রশিক্ষণ" value={worker.training} className="sm:col-span-2" />
          ) : null}
          {worker.bio ? (
            <DetailRow label="পরিচিতি" value={worker.bio} className="sm:col-span-2" />
          ) : null}
          {worker.contractNote ? (
            <DetailRow
              label="চুক্তিভিত্তিক কাজ"
              value={worker.contractNote}
              className="sm:col-span-2"
            />
          ) : null}
        </dl>
        {worker.engineer ? <EngineerInfo engineer={worker.engineer} /> : null}
      </CardContent>
    </Card>
  );
}
