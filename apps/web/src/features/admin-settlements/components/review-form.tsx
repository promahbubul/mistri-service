'use client';

import {
  PAYMENT_METHOD_LABELS,
  formatTaka,
  reviewSettlementBodySchema,
  type ReviewSettlementBody,
  type Settlement,
} from '@/contracts';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { FormField, describedBy } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toApiError } from '@/lib/api-error';

import { useReviewSettlement } from '../hooks';

const NOTE_MAX_LENGTH = 255;

/**
 * Approve or reject one waiting payment. Neither can be undone, so both take a second step:
 * approving asks whether the money really came, rejecting asks for the reason.
 */
export function ReviewForm({ settlement }: { settlement: Settlement }) {
  const review = useReviewSettlement();
  const [decision, setDecision] = useState<ReviewSettlementBody['decision'] | null>(null);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const noteId = `reject-note-${settlement.id}`;

  const choose = (next: ReviewSettlementBody['decision'] | null) => {
    setDecision(next);
    setNoteError(undefined);
    setFormError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = reviewSettlementBodySchema.safeParse(
      decision === 'REJECTED' ? { decision, note } : { decision },
    );
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message);
      return;
    }
    setNoteError(undefined);
    setFormError(null);
    review.mutate(
      { id: settlement.id, ...parsed.data },
      {
        onSuccess: ({ status, amount }) => {
          choose(null);
          toast.success(
            status === 'VERIFIED'
              ? `${formatTaka(amount)} পরিশোধ অনুমোদন হয়েছে`
              : `${formatTaka(amount)} পরিশোধ প্রত্যাখ্যান হয়েছে`,
          );
        },
        onError: (error) => {
          const apiError = toApiError(error);
          // This form goes away when the list shows the other admin's decision.
          if (apiError.code === 'SETTLEMENT_ALREADY_REVIEWED') toast.error(apiError.message);
          else setFormError(apiError.message);
        },
      },
    );
  };

  const approving = decision === 'VERIFIED';
  return (
    <>
      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button size="lg" className="h-11 px-5" onClick={() => choose('VERIFIED')}>
          অনুমোদন করুন
        </Button>
        <Button
          variant="destructive"
          size="lg"
          className="h-11 px-5"
          onClick={() => choose('REJECTED')}
        >
          প্রত্যাখ্যান করুন
        </Button>
      </div>
      <FormDialog
        open={decision !== null}
        onOpenChange={(next) => !next && choose(null)}
        title={approving ? 'পরিশোধ অনুমোদন' : 'পরিশোধ প্রত্যাখ্যান'}
        description={`${formatTaka(settlement.amount)} · TrxID ${settlement.trxId}`}
      >
        <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
          {approving ? (
            <p>
              আমাদের {PAYMENT_METHOD_LABELS[settlement.method]} অ্যাকাউন্টে TrxID{' '}
              <span className="font-mono font-semibold break-all">{settlement.trxId}</span> দিয়ে ঠিক{' '}
              <strong>{formatTaka(settlement.amount)}</strong> এসেছে কি? অনুমোদন করলে এই কাজগুলোর
              কমিশন পরিশোধিত হয়ে যাবে, আর বদলানো যাবে না।
            </p>
          ) : (
            <FormField
              id={noteId}
              label="প্রত্যাখ্যানের কারণ"
              error={noteError}
              hint="একবার প্রত্যাখ্যান করলে আর বদলানো যাবে না। মিস্ত্রীকে আবার টাকার তথ্য পাঠাতে হবে।"
            >
              <Textarea
                id={noteId}
                autoFocus
                rows={2}
                maxLength={NOTE_MAX_LENGTH}
                placeholder="যেমন: এই TrxID-এর টাকা আমাদের অ্যাকাউন্টে আসেনি"
                value={note}
                aria-invalid={Boolean(noteError)}
                aria-describedby={describedBy(noteId, noteError, 'hint')}
                onChange={(event) => {
                  setNote(event.target.value);
                  setNoteError(undefined);
                }}
              />
            </FormField>
          )}
          <FormError message={formError} />
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant={approving ? 'default' : 'destructive'}
              size="lg"
              className="h-11 px-5"
              disabled={review.isPending}
            >
              {review.isPending
                ? 'জমা হচ্ছে…'
                : approving
                  ? 'হ্যাঁ, টাকা এসেছে'
                  : 'প্রত্যাখ্যান নিশ্চিত করুন'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 px-5"
              disabled={review.isPending}
              onClick={() => choose(null)}
            >
              ফিরে যান
            </Button>
          </div>
        </form>
      </FormDialog>
    </>
  );
}
