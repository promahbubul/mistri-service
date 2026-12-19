'use client';

import { formatPhoneLocal, formatTaka, toBanglaDigits, type AdminSettlement } from '@/contracts';
import { ImageIcon } from 'lucide-react';
import { useParams } from 'next/navigation';

import { DetailPage } from '@/components/layout/detail-page';
import { DetailColumns } from '@/components/layout/detail-sheet';
import { Button } from '@/components/ui/button';
import { Person } from '@/features/bookings/components/booking-parts';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { Section } from '@/features/shop/components/order-parts';
import { formatDateTime } from '@/lib/format';

import { useAdminSettlement, useWorkerCommissions } from '../hooks';
import { settlementJobs } from '../jobs';

import { ReviewForm } from './review-form';
import { SettlementStatusBadge } from './settlement-parts';
import { TrxIdBox } from './trx-id-box';

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function SettlementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useAdminSettlement(id);
  return (
    <DetailPage
      back={{ href: '/admin/settlements', label: 'সব পরিশোধ' }}
      query={query}
      missing="এই পরিশোধ পাওয়া যায়নি"
    >
      {(settlement) => <Details settlement={settlement} />}
    </DetailPage>
  );
}

/** One payment a worker sent: what to look for in the account, who sent it and for which jobs. */
function Details({ settlement }: { settlement: AdminSettlement }) {
  const { status, worker } = settlement;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">পরিশোধ {formatTaka(settlement.amount)}</h1>
        <SettlementStatusBadge status={status} />
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        পাঠানো হয়েছে {formatDateTime(settlement.createdAt)}
      </p>
      <DetailColumns
        main={
          <>
            <Section title="টাকা মিলিয়ে দেখুন">
              <TrxIdBox method={settlement.method} trxId={settlement.trxId} />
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
              {status === 'PENDING' ? <ReviewForm settlement={settlement} /> : null}
            </Section>
            <Section title="যে কাজগুলোর কমিশন">
              <Jobs settlement={settlement} />
            </Section>
          </>
        }
        side={
          <Person
            title="মিস্ত্রী"
            name={worker.name}
            code={worker.workerCode}
            phone={worker.phone}
            href={`/admin/workers/${worker.id}`}
            hiddenPhone="ফোন নম্বর নেই।"
          />
        }
      />
    </>
  );
}

/** Loaded apart from the payment: without it the admin can still match the TrxID. */
function Jobs({ settlement }: { settlement: AdminSettlement }) {
  const query = useWorkerCommissions(settlement.workerId);
  if (query.isPending) {
    return (
      <div aria-busy className="h-16 animate-pulse rounded-lg bg-muted">
        <span className="sr-only">কাজের তালিকা আনা হচ্ছে…</span>
      </div>
    );
  }
  if (!query.data) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
        কাজের তালিকা আনা যায়নি।
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>
          আবার চেষ্টা করুন
        </Button>
      </div>
    );
  }
  const { jobs, missing } = settlementJobs(settlement, query.data);
  return (
    <>
      {jobs.length > 0 ? (
        <ul className="flex flex-col divide-y">
          {jobs.map((job) => (
            <li key={job.id} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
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
      {settlement.commissionIds.length === 0 ? (
        <p className="text-sm text-muted-foreground">কোনো কাজ যুক্ত নেই।</p>
      ) : null}
    </>
  );
}
