'use client';

import {
  BOOKING_REASON_MAX_LENGTH,
  CUSTOMER_PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  formatTaka,
  type Booking,
} from '@/contracts';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { FormField, describedBy } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Chip } from '@/features/bookings/components/chip';
import { toApiError } from '@/lib/api-error';

import {
  actionText,
  adminFormActions,
  isForward,
  needsPayment,
  needsText,
  toActionBody,
  type AdminFormAction,
  type AdminFormErrors,
  type CustomerPaymentMethod,
} from '../actions';
import { useAdminBookingAction } from '../hooks';

/** The admin's moves besides assigning. Each takes a second step that says what happens. */
export function BookingActions({ booking }: { booking: Booking }) {
  const [action, setAction] = useState<AdminFormAction | null>(null);
  const actions = adminFormActions(booking.actions);

  if (actions.length === 0) return null;
  // An action picked before a refetch may no longer be allowed.
  const open = action !== null && actions.includes(action);
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((name) => (
        <Button
          key={name}
          variant={isForward(name) ? 'default' : name === 'CANCEL' ? 'destructive' : 'outline'}
          size="lg"
          className="h-11 px-5"
          onClick={() => setAction(name)}
        >
          {actionText(name, booking.status).button}
        </Button>
      ))}
      <BookingActionDialog
        booking={booking}
        action={open ? action : null}
        onClose={() => setAction(null)}
      />
    </div>
  );
}

/** The second step of one action, also opened from the row menu of the booking list. */
export function BookingActionDialog({
  booking,
  action,
  onClose,
}: {
  booking: Booking;
  action: AdminFormAction | null;
  onClose: () => void;
}) {
  return (
    <FormDialog
      open={action !== null}
      onOpenChange={(next) => !next && onClose()}
      title={action ? actionText(action, booking.status).button : ''}
      description={`বুকিং ${booking.bookingNo}`}
    >
      {action ? (
        <ActionForm key={action} booking={booking} action={action} onClose={onClose} />
      ) : null}
    </FormDialog>
  );
}

function ActionForm({
  booking,
  action,
  onClose,
}: {
  booking: Booking;
  action: AdminFormAction;
  onClose: () => void;
}) {
  const send = useAdminBookingAction(booking.id);
  const [text, setText] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<CustomerPaymentMethod | null>(null);
  const [errors, setErrors] = useState<AdminFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const copy = actionText(action, booking.status);
  const textId = `booking-${action.toLowerCase()}-text`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = toActionBody(action, { text, method, amount });
    if ('errors' in result) {
      setErrors(result.errors);
      return;
    }
    setFormError(null);
    send.mutate(
      { action, body: result.body },
      {
        onSuccess: () => {
          toast.success(copy.done);
          onClose();
        },
        onError: (error) => {
          const apiError = toApiError(error);
          if (apiError.code === 'BOOKING_STATUS_CONFLICT') {
            toast.error(apiError.message);
            onClose();
          } else {
            setFormError(apiError.message);
          }
        },
      },
    );
  };

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
      <p>{copy.explain}</p>
      {needsPayment(action) ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">
            গ্রাহক কীভাবে টাকা দিয়েছেন?
            {booking.finalAmount !== null ? ` (বিল ${formatTaka(booking.finalAmount)})` : ''}
          </p>
          <div role="group" aria-label="টাকা দেওয়ার মাধ্যম" className="flex flex-wrap gap-2">
            {CUSTOMER_PAYMENT_METHODS.map((value) => (
              <Chip
                key={value}
                selected={method === value}
                onClick={() => {
                  setMethod(value);
                  setErrors((now) => ({ ...now, method: undefined }));
                }}
              >
                {PAYMENT_METHOD_LABELS[value]}
              </Chip>
            ))}
          </div>
          {errors.method ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.method}
            </p>
          ) : null}
        </div>
      ) : null}
      {action === 'COMPLETE' ? (
        <FormField id="booking-complete-amount" label="মোট বিল (টাকা)" error={errors.amount}>
          <Input
            id="booking-complete-amount"
            autoFocus
            inputMode="numeric"
            autoComplete="off"
            className="h-11"
            value={amount}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={describedBy('booking-complete-amount', errors.amount)}
            onChange={(event) => {
              setAmount(event.target.value);
              setErrors((now) => ({ ...now, amount: undefined }));
            }}
          />
        </FormField>
      ) : null}
      {needsText(action) ? (
        <FormField
          id={textId}
          label={copy.label}
          error={errors.text}
          hint="গ্রাহক আর মিস্ত্রী বুকিংয়ের ইতিহাসে লেখাটা দেখতে পারেন।"
        >
          <Textarea
            id={textId}
            autoFocus={!isForward(action)}
            rows={2}
            maxLength={BOOKING_REASON_MAX_LENGTH}
            value={text}
            aria-invalid={Boolean(errors.text)}
            aria-describedby={describedBy(textId, errors.text, 'hint')}
            onChange={(event) => {
              setText(event.target.value);
              setErrors((now) => ({ ...now, text: undefined }));
            }}
          />
        </FormField>
      ) : null}
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant={isForward(action) ? 'default' : 'destructive'}
          size="lg"
          className="h-11 px-5"
          disabled={send.isPending}
        >
          {send.isPending ? 'জমা হচ্ছে…' : copy.confirm}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 px-5"
          disabled={send.isPending}
          onClick={onClose}
        >
          ফিরে যান
        </Button>
      </div>
    </form>
  );
}
