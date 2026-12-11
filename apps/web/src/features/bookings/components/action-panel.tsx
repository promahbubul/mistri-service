'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  BOOKING_ACTION_LABELS,
  CUSTOMER_PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  bookingReasonBodySchema,
  formatTaka,
  type Booking,
  type BookingAction,
} from '@mistri/shared';
import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { toApiError, type ApiError } from '@/lib/api-error';

import { bookingQueryKeys, useBookingAction } from '../hooks';

import { Chip } from './chip';

/** Actions that ask for a reason, with what the panel says about them. */
const REASON_ACTIONS = {
  CANCEL: {
    intro: 'বুকিংটা বাতিল হয়ে যাবে। কেন বাতিল করছেন, লিখুন।',
    placeholder: 'যেমন: সময় মিলছে না, পরে আবার বুক করব',
    submit: 'বাতিল করুন',
  },
  DISPUTE: {
    intro: 'কাজে সমস্যা থাকলে জানান। অ্যাডমিন দুই পক্ষের সাথে কথা বলে সমাধান করবেন।',
    placeholder: 'যেমন: লাইট এখনো জ্বলছে না, বিল বেশি চেয়েছেন',
    submit: 'অভিযোগ পাঠান',
  },
  REJECT: {
    intro: 'কাজটা নিতে না পারলে কারণ লিখুন। অ্যাডমিন অন্য মিস্ত্রী দেবেন।',
    placeholder: 'যেমন: ওই সময়ে অন্য কাজ আছে',
    submit: 'প্রত্যাখ্যান করুন',
  },
} as const;
type ReasonAction = keyof typeof REASON_ACTIONS;
type CustomerPaymentMethod = (typeof CUSTOMER_PAYMENT_METHODS)[number];

const isReasonAction = (action: BookingAction): action is ReasonAction => action in REASON_ACTIONS;

/** Actions that open a panel. */
export type PanelAction = 'CONFIRM' | ReasonAction;
export const isPanelAction = (action: BookingAction): action is PanelAction =>
  action === 'CONFIRM' || isReasonAction(action);

/** The form for one action, under the buttons. Closes itself once the action went through. */
export function ActionPanel({
  booking,
  action,
  onClose,
}: {
  booking: Booking;
  action: PanelAction;
  onClose: () => void;
}) {
  return (
    <Card className="border-primary">
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <h2 className="flex-1 text-lg font-semibold">{BOOKING_ACTION_LABELS[action]}</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="বন্ধ করুন" onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
        {action === 'CONFIRM' ? (
          <ConfirmForm booking={booking} onDone={onClose} />
        ) : (
          <ReasonForm booking={booking} action={action} onDone={onClose} />
        )}
      </CardContent>
    </Card>
  );
}

/** When the booking changed meanwhile (409), show it as it is now. */
function useConflictRefresh(bookingId: string) {
  const queryClient = useQueryClient();
  return (error: ApiError) => {
    if (error.code === 'BOOKING_STATUS_CONFLICT') {
      void queryClient.invalidateQueries({ queryKey: bookingQueryKeys.detail(bookingId) });
    }
  };
}

function ReasonForm({
  booking,
  action,
  onDone,
}: {
  booking: Booking;
  action: ReasonAction;
  onDone: () => void;
}) {
  const mutation = useBookingAction(booking.id, action);
  const refreshOnConflict = useConflictRefresh(booking.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(bookingReasonBodySchema),
    defaultValues: { reason: '' },
    mode: 'onTouched',
  });
  const error = form.formState.errors.reason?.message;
  const copy = REASON_ACTIONS[action];

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit((body) => {
        setFormError(null);
        mutation.mutate(body, {
          onSuccess: onDone,
          onError: (failure) => {
            const apiError = toApiError(failure);
            refreshOnConflict(apiError);
            const reason = apiError.fieldErrors().reason;
            if (reason) form.setError('reason', { type: 'server', message: reason });
            else setFormError(apiError.message);
          },
        });
      })}
    >
      <p className="text-muted-foreground">{copy.intro}</p>
      <FormError message={formError} />
      <FormField id="reason" label="কারণ" error={error}>
        <Textarea
          id="reason"
          rows={3}
          autoFocus
          placeholder={copy.placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy('reason', error)}
          {...form.register('reason', {
            onChange: () => {
              if (form.getFieldState('reason').error) void form.trigger('reason');
            },
          })}
        />
      </FormField>
      <Button
        type="submit"
        size="lg"
        variant={action === 'DISPUTE' ? 'action' : 'destructive'}
        className="h-11 w-full sm:w-fit"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? 'পাঠানো হচ্ছে…' : copy.submit}
      </Button>
    </form>
  );
}

function ConfirmForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const mutation = useBookingAction(booking.id, 'CONFIRM');
  const refreshOnConflict = useConflictRefresh(booking.id);
  const [method, setMethod] = useState<CustomerPaymentMethod | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!method) {
          setMessage('কীভাবে টাকা দিয়েছেন, বাছুন');
          return;
        }
        setMessage(null);
        mutation.mutate(
          { paymentMethod: method },
          {
            onSuccess: onDone,
            onError: (failure) => {
              const apiError = toApiError(failure);
              refreshOnConflict(apiError);
              setMessage(apiError.message);
            },
          },
        );
      }}
    >
      {booking.finalAmount !== null ? (
        <div className="flex items-center justify-between rounded-lg bg-primary/10 px-4 py-3">
          <span className="text-muted-foreground">মিস্ত্রীর বিল</span>
          <span className="text-2xl font-bold text-primary">{formatTaka(booking.finalAmount)}</span>
        </div>
      ) : null}
      <p className="text-muted-foreground">
        কাজ ঠিকমতো হয়েছে আর মিস্ত্রীকে টাকা দিয়েছেন? তাহলে নিশ্চিত করুন। সমস্যা থাকলে এটা বন্ধ করে
        &quot;অভিযোগ করুন&quot; বাছুন।
      </p>
      <p className="text-sm font-medium">কীভাবে টাকা দিয়েছেন?</p>
      <div role="group" aria-label="টাকা দেওয়ার মাধ্যম" className="flex flex-wrap gap-2">
        {CUSTOMER_PAYMENT_METHODS.map((value) => (
          <Chip
            key={value}
            selected={method === value}
            onClick={() => {
              setMethod(value);
              setMessage(null);
            }}
          >
            {PAYMENT_METHOD_LABELS[value]}
          </Chip>
        ))}
      </div>
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        variant="action"
        className="h-11 w-full sm:w-fit"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? 'পাঠানো হচ্ছে…' : 'কাজ নিশ্চিত করুন'}
      </Button>
    </form>
  );
}
