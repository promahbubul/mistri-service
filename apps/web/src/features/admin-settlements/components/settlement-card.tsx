'use client';

import {
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_STATUS_LABELS,
  formatPhoneLocal,
  formatTaka,
  toBanglaDigits,
  type Settlement,
} from '@mistri/shared';
import { Copy, ImageIcon } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useWorkerCommissions } from '../hooks';
import { settlementJobs } from '../jobs';

import { ReviewForm } from './review-form';

const STATUS_TONES = {
  PENDING: 'bg-action/15 text-foreground',
  VERIFIED: 'bg-primary/10 text-primary',
  REJECTED: 'bg-destructive/10 text-destructive',
} as const;

/** Throws (instead of failing quietly) where `clipboard` is missing: plain http pages. */
async function copyTrxId(trxId: string) {
  await navigator.clipboard.writeText(trxId);
}

/** One payment a worker sent: what to look for in the account, who sent it and for which jobs. */
export function SettlementCard({ settlement }: { settlement: Settlement }) {
  const { status, trxId } = settlement;
  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">{formatTaka(settlement.amount)}</h2>
          <p className="text-sm text-muted-foreground">{formatDateTime(settlement.createdAt)}</p>
        </div>
        <span
          className={cn(
            'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
            STATUS_TONES[status],
          )}
        >
          {SETTLEMENT_STATUS_LABELS[status]}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-lg bg-muted p-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {PAYMENT_METHOD_LABELS[settlement.method]} TrxID
          </p>
          {/* English digits, exactly as the payment app shows it. */}
          <p className="font-mono text-lg font-semibold break-all">{trxId}</p>
        </div>
        <Button
          variant="outline"
          className="h-10"
          aria-label="TrxID কপি করুন"
          onClick={() => {
            copyTrxId(trxId).then(
              () => toast.success('TrxID কপি হয়েছে'),
              () => toast.error('কপি করা যায়নি, TrxID দেখে লিখুন'),
            );
          }}
        >
          <Copy aria-hidden />
          কপি
        </Button>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <DetailRow
          label="যে অ্যাকাউন্ট থেকে পাঠানো"
          value={formatPhoneLocal(settlement.senderAccount) || 'দেওয়া হয়নি'}
          className="break-words"
        />
        {settlement.verifiedAt ? (
          <DetailRow label="যাচাইয়ের সময়" value={formatDateTime(settlement.verifiedAt)} />
        ) : null}
        {settlement.note ? (
          <DetailRow
            // A review replaces the worker's note with the admin's.
            label={status === 'PENDING' ? 'মিস্ত্রীর কথা' : 'অ্যাডমিনের নোট'}
            value={settlement.note}
            className="break-words sm:col-span-2"
          />
        ) : null}
      </dl>
      {settlement.proofUrl ? (
        <Button asChild variant="outline" className="h-10 w-fit">
          <a href={settlement.proofUrl} target="_blank" rel="noreferrer">
            <ImageIcon aria-hidden />
            স্ক্রিনশট দেখুন
          </a>
        </Button>
      ) : null}

      <WorkerAndJobs settlement={settlement} />
      {status === 'PENDING' ? <ReviewForm settlement={settlement} /> : null}
    </article>
  );
}

/** Loaded apart from the payment: without it the admin can still match the TrxID. */
function WorkerAndJobs({ settlement }: { settlement: Settlement }) {
  const query = useWorkerCommissions(settlement.workerId);

  if (query.isPending) {
    return (
      <div aria-busy className="h-16 animate-pulse rounded-lg bg-muted">
        <span className="sr-only">মিস্ত্রীর তথ্য আনা হচ্ছে…</span>
      </div>
    );
  }
  if (!query.data) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
        মিস্ত্রীর তথ্য আনা যায়নি।
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>
          আবার চেষ্টা করুন
        </Button>
      </div>
    );
  }

  const { worker, jobs, missing } = settlementJobs(settlement, query.data);
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <p>
        <span className="font-semibold">{worker?.name ?? 'নাম পাওয়া যায়নি'}</span>
        {worker ? (
          <span className="text-muted-foreground">
            {worker.workerCode ? ` · ${worker.workerCode}` : ''}
            {' · '}
            <a href={`tel:${worker.phone}`} className="underline-offset-4 hover:underline">
              {formatPhoneLocal(worker.phone)}
            </a>
          </span>
        ) : null}
      </p>
      {jobs.length > 0 ? (
        <ul aria-label="যে কাজগুলোর কমিশন" className="flex flex-col gap-1 text-sm">
          {jobs.map((job) => (
            <li key={job.id} className="flex justify-between gap-3">
              <span className="text-muted-foreground">
                {job.skill.nameBn} · {job.bookingNo}
              </span>
              <span className="font-medium">{formatTaka(job.amount)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {missing > 0 ? (
        <p className="text-sm text-muted-foreground">
          {jobs.length > 0 ? 'আরও ' : ''}
          {toBanglaDigits(missing)}টি কাজের কমিশন
        </p>
      ) : null}
    </div>
  );
}
