'use client';

import { ORDER_REASON_MAX_LENGTH, type AdminOrderDetail, type OrderAction } from '@/contracts';
import Link from 'next/link';
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toApiError } from '@/lib/api-error';

import { actionText, toActionRequest } from '../actions';
import { isOrderConflict, useAdminOrderAction } from '../hooks';

/** The admin's moves on one order. A button opens the question, the question sends it. */
export function OrderActions({ order }: { order: AdminOrderDetail }) {
  const [chosen, setChosen] = useState<OrderAction | null>(null);
  // Gone when the order changed meanwhile.
  const action = chosen && order.actions.includes(chosen) ? chosen : null;

  if (order.actions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {order.actions.map((name) => (
        <Button
          key={name}
          variant={name === 'CANCEL' ? 'destructive' : 'default'}
          className="h-11 px-5"
          onClick={() => setChosen(name)}
        >
          {actionText(name, order).button}
        </Button>
      ))}
      <OrderActionDialog order={order} action={action} onClose={() => setChosen(null)} />
    </div>
  );
}

/** The second step of one action, also opened from the row menu of the order list. */
export function OrderActionDialog({
  order,
  action,
  onClose,
}: {
  order: AdminOrderDetail;
  action: OrderAction | null;
  onClose: () => void;
}) {
  return (
    <FormDialog
      open={action !== null}
      onOpenChange={(next) => !next && onClose()}
      title={action ? actionText(action, order).button : ''}
      description={`অর্ডার ${order.orderNo}`}
    >
      {action ? <ActionForm key={action} order={order} action={action} onClose={onClose} /> : null}
    </FormDialog>
  );
}

function ActionForm({
  order,
  action,
  onClose,
}: {
  order: AdminOrderDetail;
  action: OrderAction;
  onClose: () => void;
}) {
  const id = useId();
  const act = useAdminOrderAction(order.id);
  const [text, setText] = useState('');
  const [textError, setTextError] = useState<string>();
  const { question, confirm, done } = actionText(action, order);
  const cancelling = action === 'CANCEL';
  const failure = act.error ? toApiError(act.error) : null;
  const hint = 'ক্রেতা এটা দেখতে পাবেন।';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = toActionRequest(action, text);
    if (!parsed.ok) {
      setTextError(parsed.error);
      return;
    }
    act.mutate(parsed.request, {
      onSuccess: () => {
        toast.success(done);
        onClose();
      },
    });
  };

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
      <p className="font-medium">{question}</p>
      <FormField
        id={id}
        label={cancelling ? 'বাতিলের কারণ' : 'নোট (ইচ্ছা হলে)'}
        error={textError}
        hint={hint}
      >
        <Textarea
          id={id}
          rows={2}
          autoFocus={cancelling}
          maxLength={ORDER_REASON_MAX_LENGTH}
          placeholder={cancelling ? 'যেমন: জিনিসটা এখন আর পাওয়া যাচ্ছে না' : undefined}
          value={text}
          aria-invalid={Boolean(textError)}
          aria-describedby={describedBy(id, textError, hint)}
          onChange={(event) => {
            setText(event.target.value);
            setTextError(undefined);
          }}
        />
      </FormField>
      {failure && !isOrderConflict(failure.code) ? <FormError message={failure.message} /> : null}
      {failure?.code === 'OUT_OF_STOCK' ? (
        <p className="text-sm">
          দোকানে আরও থাকলে{' '}
          <Link href="/admin/products" className="font-medium text-primary underline">
            পণ্যের পাতায় স্টক বাড়িয়ে
          </Link>{' '}
          আবার নিশ্চিত করুন। না থাকলে অর্ডারটা বাতিল করুন।
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant={cancelling ? 'destructive' : 'default'}
          className="h-11 px-5"
          disabled={act.isPending}
        >
          {act.isPending ? 'জমা হচ্ছে…' : confirm}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-5"
          disabled={act.isPending}
          onClick={onClose}
        >
          ফিরে যান
        </Button>
      </div>
    </form>
  );
}
