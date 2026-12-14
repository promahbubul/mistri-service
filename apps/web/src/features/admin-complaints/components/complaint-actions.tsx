'use client';

import {
  COMPLAINT_RESOLUTION_MAX_LENGTH,
  canCloseComplaint,
  type AdminComplaint,
  type UpdateComplaintBody,
} from '@/contracts';
import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { FormField, describedBy } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useBooking } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';

import {
  CLOSING_TEXT,
  MOVE_TEXT,
  complaintMoves,
  toClosingBody,
  type ClosingMove,
} from '../actions';
import { useUpdateComplaint } from '../hooks';

/** The moves allowed from the complaint's status; closing it asks for a decision first. */
export function ComplaintActions({ complaint }: { complaint: AdminComplaint }) {
  const update = useUpdateComplaint(complaint.booking?.id);
  const [closing, setClosing] = useState<ClosingMove | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const moves = complaintMoves(complaint.status);

  if (moves.length === 0) return null;

  const close = () => {
    setFormError(null);
    setClosing(null);
  };
  const send = (body: UpdateComplaintBody) => {
    setFormError(null);
    update.mutate(
      { id: complaint.id, body },
      {
        onSuccess: () => {
          toast.success(MOVE_TEXT[body.status].done);
          close();
        },
        onError: (error) => {
          const apiError = toApiError(error);
          if (apiError.code === 'COMPLAINT_STATUS_CONFLICT') {
            toast.error(apiError.message);
            close();
          } else {
            setFormError(apiError.message);
          }
        },
      },
    );
  };

  // A move picked before a refetch may no longer be allowed.
  const open = closing !== null && moves.includes(closing);
  const form =
    open && closing ? (
      <ClosingForm
        key={closing}
        id={complaint.id}
        move={closing}
        pending={update.isPending}
        formError={formError}
        onSubmit={send}
        onClose={close}
      />
    ) : null;
  return (
    <div className="flex flex-col gap-3 border-t pt-3">
      <FormDialog
        open={open}
        onOpenChange={(next) => !next && close()}
        title={closing ? MOVE_TEXT[closing].button : ''}
      >
        {form && complaint.booking ? (
          <UnlessDisputed bookingId={complaint.booking.id} onClose={close}>
            {form}
          </UnlessDisputed>
        ) : (
          form
        )}
      </FormDialog>
      {open ? null : <FormError message={formError} />}
      <div className="flex flex-wrap gap-2">
        {moves.map((move) => (
          <Button
            key={move}
            size="lg"
            variant={move === 'RESOLVED' ? 'default' : 'outline'}
            className="h-11 px-5"
            disabled={update.isPending}
            onClick={() => (move === 'IN_REVIEW' ? send({ status: move }) : setClosing(move))}
          >
            {MOVE_TEXT[move].button}
          </Button>
        ))}
      </div>
    </div>
  );
}

/**
 * The complaint behind a disputed booking closes with the booking, never on its own. The complaint
 * does not say how its booking stands, so look before the admin writes a decision.
 */
function UnlessDisputed({
  bookingId,
  onClose,
  children,
}: {
  bookingId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const booking = useBooking(bookingId);

  if (booking.isPending) {
    return (
      <div aria-busy className="h-28 animate-pulse rounded-lg bg-muted">
        <span className="sr-only">বুকিংয়ের অবস্থা দেখা হচ্ছে…</span>
      </div>
    );
  }
  // When the booking cannot be read, the api still refuses a wrong close.
  if (canCloseComplaint(booking.data?.status ?? null)) return children;
  return (
    <div className="flex flex-col gap-3">
      <p>এই বুকিং এখন বিরোধে আছে। বুকিংয়ের পাতায় গিয়ে নিষ্পত্তি করুন, অভিযোগটা তখন নিজেই বন্ধ হবে।</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="lg" className="h-11 px-5">
          <Link href={`/admin/bookings/${bookingId}`}>বুকিংয়ে যান</Link>
        </Button>
        <Button variant="outline" size="lg" className="h-11 px-5" onClick={onClose}>
          ফিরে যান
        </Button>
      </div>
    </div>
  );
}

function ClosingForm({
  id,
  move,
  pending,
  formError,
  onSubmit,
  onClose,
}: {
  id: string;
  move: ClosingMove;
  pending: boolean;
  formError: string | null;
  onSubmit: (body: UpdateComplaintBody) => void;
  onClose: () => void;
}) {
  const [resolution, setResolution] = useState('');
  const [error, setError] = useState<string>();
  const text = CLOSING_TEXT[move];
  const fieldId = `resolution-${id}`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = toClosingBody(move, resolution);
    if ('error' in result) setError(result.error);
    else onSubmit(result.body);
  };

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
      <FormField
        id={fieldId}
        label={text.label}
        error={error}
        hint="যিনি অভিযোগ করেছেন তিনি লেখাটা দেখবেন। বন্ধ করা অভিযোগ আর খোলা যায় না।"
      >
        <Textarea
          id={fieldId}
          autoFocus
          rows={3}
          maxLength={COMPLAINT_RESOLUTION_MAX_LENGTH}
          placeholder={text.placeholder}
          value={resolution}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(fieldId, error, 'hint')}
          onChange={(event) => {
            setResolution(event.target.value);
            setError(undefined);
          }}
        />
      </FormField>
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          size="lg"
          variant={move === 'REJECTED' ? 'destructive' : 'default'}
          className="h-11 px-5"
          disabled={pending}
        >
          {pending ? 'জমা হচ্ছে…' : text.confirm}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 px-5"
          disabled={pending}
          onClick={onClose}
        >
          ফিরে যান
        </Button>
      </div>
    </form>
  );
}
