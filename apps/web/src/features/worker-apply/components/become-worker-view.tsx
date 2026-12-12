'use client';

import { CircleCheck, ClipboardCheck, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useMe } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api-error';

import { useMyWorkerProfile } from '../hooks';
import { applyFormFromProfile, emptyApplyForm } from '../schemas';

import { ApplyWizard } from './apply-wizard';

const Loading = () => <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted" />;

function Submitted() {
  return (
    <Card>
      <EmptyState
        icon={CircleCheck}
        title="আপনার আবেদন জমা হয়েছে"
        description="অ্যাডমিন আপনার NID আর তথ্য যাচাই করে অনুমোদন দিলে মিস্ত্রী আইডি পাবেন। দরকার হলে আপনাকে ফোন করা হবে।"
        action={
          <Button asChild>
            <Link href="/dashboard">ড্যাশবোর্ডে যান</Link>
          </Button>
        }
      />
    </Card>
  );
}

/**
 * /become-worker: a customer applies; a rejected worker fixes the application and applies again.
 */
export function BecomeWorkerView() {
  const me = useMe();
  const [submitted, setSubmitted] = useState(false);
  const isWorker = me.data?.role === 'WORKER';
  const worker = useMyWorkerProfile(isWorker && !submitted);

  if (submitted) return <Submitted />;
  if (me.isPending) return <Loading />;
  if (me.isError) {
    return <ErrorState message={toApiError(me.error).message} onRetry={() => void me.refetch()} />;
  }
  if (me.data.role === 'CUSTOMER') {
    return <ApplyWizard initial={emptyApplyForm} onDone={() => setSubmitted(true)} />;
  }
  if (me.data.role === 'ADMIN') {
    return (
      <Card>
        <EmptyState icon={ShieldAlert} title="অ্যাডমিন অ্যাকাউন্ট দিয়ে মিস্ত্রী হওয়া যায় না" />
      </Card>
    );
  }

  if (worker.isPending) return <Loading />;
  if (worker.isError) {
    return (
      <ErrorState
        message={toApiError(worker.error).message}
        onRetry={() => void worker.refetch()}
      />
    );
  }
  if (worker.data.status !== 'REJECTED') {
    return (
      <Card>
        <EmptyState
          icon={ClipboardCheck}
          title="আপনার আবেদন আগেই জমা হয়েছে"
          description="আবেদনের অবস্থা ড্যাশবোর্ডে দেখা যাবে।"
          action={
            <Button asChild variant="outline">
              <Link href="/dashboard">ড্যাশবোর্ডে যান</Link>
            </Button>
          }
        />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <Card className="border-destructive/30 bg-destructive/5">
        <CardContent className="flex flex-col gap-1">
          <p className="font-semibold">আগের আবেদন গ্রহণ করা হয়নি</p>
          {worker.data.rejectionReason ? (
            <p className="text-sm">কারণ: {worker.data.rejectionReason}</p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            আগের তথ্য ভরা আছে। NID নম্বর আর ছবি আবার দিন, দরকার মতো বদলে জমা দিন।
          </p>
        </CardContent>
      </Card>
      <ApplyWizard initial={applyFormFromProfile(worker.data)} onDone={() => setSubmitted(true)} />
    </div>
  );
}
