'use client';

import {
  canReviewOrderPayment,
  formatPhoneLocal,
  formatTaka,
  ORDER_REASON_MAX_LENGTH,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  reviewOrderPaymentBodySchema,
  type AdminOrderDetail,
  type ReviewOrderPaymentBody,
} from '@/contracts';
import { ImageIcon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { TrxIdBox } from '@/features/admin-settlements/components/trx-id-box';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { Section } from '@/features/shop/components/order-parts';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';

import { isOrderConflict, useReviewOrderPayment } from '../hooks';

/** Money sent by wallet: what to look for in our account, and the decision while it waits. */
export function PaymentCard({ order }: { order: AdminOrderDetail }) {
  return (
    <Section title="মোবাইলে পাঠানো টাকা">
      {order.trxId ? <TrxIdBox method={order.paymentMethod} trxId={order.trxId} /> : null}
      <dl className="grid gap-3 sm:grid-cols-2">
        <DetailRow label="কত টাকা" value={formatTaka(order.total)} />
        <DetailRow label="অবস্থা" value={PAYMENT_STATUS_LABELS[order.paymentStatus]} />
        {order.senderAccount ? (
          <DetailRow
            label="যে অ্যাকাউন্ট থেকে পাঠানো"
            value={formatPhoneLocal(order.senderAccount)}
          />
        ) : null}
        {order.paymentVerifiedAt ? (
          <DetailRow
            label="যাচাই করেছেন"
            value={[order.paymentVerifiedBy?.name, formatDateTime(order.paymentVerifiedAt)]
              .filter(Boolean)
              .join(' · ')}
          />
        ) : null}
      </dl>
      {order.proofUrl ? (
        <Button asChild variant="outline" className="h-11 w-fit">
          <a href={order.proofUrl} target="_blank" rel="noreferrer">
            <ImageIcon aria-hidden />
            স্ক্রিনশট দেখুন
          </a>
        </Button>
      ) : null}
      {/* A new TrxID starts a new decision. */}
      {canReviewOrderPayment(order) ? <ReviewForm key={order.trxId} order={order} /> : null}
    </Section>
  );
}

/** Neither answer can be changed later, so both take a second step. */
function ReviewForm({ order }: { order: AdminOrderDetail }) {
  const id = useId();
  const review = useReviewOrderPayment(order.id);
  const [decision, setDecision] = useState<ReviewOrderPaymentBody['decision'] | null>(null);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string>();
  const failure = review.error ? toApiError(review.error) : null;

  const choose = (next: typeof decision) => {
    setDecision(next);
    setNoteError(undefined);
    review.reset();
  };

  const buttons = (
    <div className="flex flex-wrap gap-2 border-t pt-4">
      <Button className="h-11 px-5" onClick={() => choose('VERIFIED')}>
        টাকা এসেছে
      </Button>
      <Button variant="destructive" className="h-11 px-5" onClick={() => choose('REJECTED')}>
        টাকা মেলেনি
      </Button>
    </div>
  );

  const approving = decision === 'VERIFIED';
  const hint = 'ক্রেতাকে এই কারণ জানানো হবে, যেন ঠিক TrxID দিতে পারেন।';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = reviewOrderPaymentBodySchema.safeParse(
      approving ? { decision } : { decision, note },
    );
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message);
      return;
    }
    review.mutate(parsed.data, {
      onSuccess: () => {
        choose(null);
        toast.success(approving ? 'টাকা যাচাই হয়েছে' : 'ক্রেতাকে জানানো হয়েছে');
      },
    });
  };

  return (
    <>
      {buttons}
      <FormDialog
        open={decision !== null}
        onOpenChange={(next) => !next && choose(null)}
        title={approving ? 'টাকা যাচাই' : 'টাকা মেলেনি'}
        description={`অর্ডার ${order.orderNo} · ${formatTaka(order.total)}`}
      >
        <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
          {approving ? (
            <p>
              আমাদের {PAYMENT_METHOD_LABELS[order.paymentMethod]} অ্যাকাউন্টে TrxID{' '}
              <span className="font-mono font-semibold break-all">{order.trxId}</span> দিয়ে ঠিক{' '}
              <strong>{formatTaka(order.total)}</strong> এসেছে কি? একবার যাচাই করলে আর বদলানো যাবে
              না।
            </p>
          ) : (
            <FormField id={id} label="কেন মেলেনি" error={noteError} hint={hint}>
              <Textarea
                id={id}
                autoFocus
                rows={2}
                maxLength={ORDER_REASON_MAX_LENGTH}
                placeholder="যেমন: এই TrxID-এর টাকা আমাদের অ্যাকাউন্টে আসেনি"
                value={note}
                aria-invalid={Boolean(noteError)}
                aria-describedby={describedBy(id, noteError, hint)}
                onChange={(event) => {
                  setNote(event.target.value);
                  setNoteError(undefined);
                }}
              />
            </FormField>
          )}
          {failure && !isOrderConflict(failure.code) ? (
            <FormError message={failure.message} />
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant={approving ? 'default' : 'destructive'}
              className="h-11 px-5"
              disabled={review.isPending}
            >
              {review.isPending ? 'জমা হচ্ছে…' : approving ? 'হ্যাঁ, টাকা এসেছে' : 'হ্যাঁ, মেলেনি'}
            </Button>
            <Button
              type="button"
              variant="outline"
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
