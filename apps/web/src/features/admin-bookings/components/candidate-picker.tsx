'use client';

import {
  BOOKING_REASON_MAX_LENGTH,
  formatPhoneLocal,
  type AssignCandidate,
  type Booking,
} from '@mistri/shared';
import { Phone, UserSearch } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { FormField, describedBy } from '@/components/form/form-field';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Chip } from '@/features/bookings/components/chip';
import { AvailabilityBadge } from '@/features/worker-search/components/availability-badge';
import { jobsText, ratingText } from '@/features/worker-search/format';
import { toApiError } from '@/lib/api-error';

import { useAdminBookingAction, useAssignCandidates } from '../hooks';

/** The workers who could do this job, best choice first. Giving it takes a second step. */
export function CandidatePicker({ booking }: { booking: Booking }) {
  const [otherAreas, setOtherAreas] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const candidates = useAssignCandidates(booking.id, otherAreas);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">কাকে কাজটা দেবেন?</h2>
          <p className="text-sm text-muted-foreground">
            &quot;{booking.skill.nameBn}&quot; কাজের অনুমোদিত মিস্ত্রীরা। দেওয়ার আগে ফোন করে জেনে নিন।
          </p>
        </div>
        <div role="group" aria-label="কোন এলাকার মিস্ত্রী" className="flex flex-wrap gap-2">
          <Chip selected={!otherAreas} onClick={() => setOtherAreas(false)}>
            এই এলাকার
          </Chip>
          <Chip selected={otherAreas} onClick={() => setOtherAreas(true)}>
            সব এলাকার
          </Chip>
        </div>

        {candidates.data ? (
          candidates.data.length === 0 ? (
            <EmptyState
              icon={UserSearch}
              title="কোনো মিস্ত্রী পাওয়া যায়নি"
              description={
                otherAreas
                  ? 'এই কাজ জানা কোনো অনুমোদিত মিস্ত্রী এখন নেই।'
                  : 'এই এলাকায় কেউ নেই। "সব এলাকার" বেছে দেখুন।'
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {candidates.data.map((worker) => (
                <li key={worker.id} className="flex flex-col gap-3 rounded-xl border p-4">
                  <Candidate worker={worker} />
                  {worker.clashingBookingNos.length > 0 ? (
                    <p className="text-sm text-destructive">
                      ওই সময়ের কাছাকাছি আরেকটা কাজ আছে: {worker.clashingBookingNos.join(', ')}
                    </p>
                  ) : pickedId === worker.id ? (
                    <AssignForm
                      bookingId={booking.id}
                      worker={worker}
                      onClose={() => setPickedId(null)}
                    />
                  ) : (
                    <Button
                      size="lg"
                      variant="outline"
                      className="h-11 sm:w-fit sm:px-5"
                      aria-label={`${worker.name}-কে কাজটা দিন`}
                      onClick={() => setPickedId(worker.id)}
                    >
                      কাজটা দিন
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : candidates.isError ? (
          <ErrorState
            message={toApiError(candidates.error).message}
            onRetry={() => void candidates.refetch()}
            retrying={candidates.isRefetching}
          />
        ) : (
          <div aria-busy className="h-40 animate-pulse rounded-xl bg-muted">
            <span className="sr-only">মিস্ত্রীদের তালিকা আনা হচ্ছে…</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Candidate({ worker }: { worker: AssignCandidate }) {
  return (
    <div className="flex items-start gap-3">
      <Avatar src={worker.avatarUrl} name={worker.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/admin/workers/${worker.id}`}
            className="font-semibold break-words underline-offset-4 hover:underline"
          >
            {worker.name}
          </Link>
          <AvailabilityBadge availability={worker.availability} />
          {worker.isRequested ? <Badge>গ্রাহক এঁকে চেয়েছেন</Badge> : null}
          {worker.inArea ? null : <Badge variant="outline">অন্য এলাকার</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">
          {worker.workerCode} · রেটিং {ratingText(worker.avgRating, worker.ratingCount)} ·{' '}
          {jobsText(worker.totalJobs)}
        </p>
        <p className="text-sm">{worker.areas.map((area) => area.nameBn).join(', ')}</p>
        <a
          href={`tel:${worker.phone}`}
          className="flex w-fit items-center gap-1.5 py-1 font-medium text-primary underline-offset-4 hover:underline"
        >
          <Phone className="size-4" aria-hidden />
          {formatPhoneLocal(worker.phone)}
        </a>
      </div>
    </div>
  );
}

function AssignForm({
  bookingId,
  worker,
  onClose,
}: {
  bookingId: string;
  worker: AssignCandidate;
  onClose: () => void;
}) {
  const assign = useAdminBookingAction(bookingId);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const noteId = 'assign-note';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    assign.mutate(
      { action: 'ASSIGN', body: { workerId: worker.id, note } },
      {
        onSuccess: () => toast.success(`${worker.name}-কে কাজটা দেওয়া হয়েছে`),
        onError: (error) => {
          const apiError = toApiError(error);
          const aboutWorker = Object.entries(apiError.fieldErrors()).find(([path]) =>
            path.endsWith('workerId'),
          )?.[1];
          if (
            apiError.code === 'BOOKING_STATUS_CONFLICT' ||
            apiError.code === 'WORKER_SCHEDULE_CLASH'
          ) {
            // The booking or the list is fetched again and shows the rest.
            toast.error(apiError.message);
            onClose();
          } else {
            setFormError(aboutWorker ?? apiError.message);
          }
        },
      },
    );
  };

  return (
    <form noValidate className="flex flex-col gap-3 border-t pt-3" onSubmit={submit}>
      <FormField
        id={noteId}
        label="নোট (ইচ্ছা হলে)"
        hint="গ্রাহক আর মিস্ত্রী বুকিংয়ের ইতিহাসে নোটটা দেখতে পারেন।"
      >
        <Textarea
          id={noteId}
          autoFocus
          rows={2}
          maxLength={BOOKING_REASON_MAX_LENGTH}
          placeholder="যেমন: সাথে মই নিয়ে যাবেন"
          value={note}
          aria-describedby={describedBy(noteId, undefined, 'hint')}
          onChange={(event) => setNote(event.target.value)}
        />
      </FormField>
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" className="h-11 px-5" disabled={assign.isPending}>
          {assign.isPending ? 'জমা হচ্ছে…' : `হ্যাঁ, ${worker.name}-কে দিন`}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 px-5"
          disabled={assign.isPending}
          onClick={onClose}
        >
          ফিরে যান
        </Button>
      </div>
    </form>
  );
}
