'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  BOOKING_ACTION_LABELS,
  BOOKING_MAX_PHOTOS,
  CUSTOMER_PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  bookingReasonBodySchema,
  formatTaka,
  type Booking,
  type BookingAction,
} from '@mistri/shared';
import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toApiError, type ApiError } from '@/lib/api-error';

import { bookingQueryKeys, useBookingAction, useRejectBooking } from '../hooks';
import {
  completeFormSchema,
  startFormSchema,
  toCompleteBody,
  type CompleteFormData,
  type CompleteFormValues,
  type StartFormValues,
} from '../schemas';

import { Chip } from './chip';
import { PhotoListField } from './photo-list-field';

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

/** Actions that open a panel. ACCEPT needs nothing and runs straight from its button. */
export type PanelAction = 'CONFIRM' | 'START' | 'COMPLETE' | ReasonAction;
export const isPanelAction = (action: BookingAction): action is PanelAction =>
  action === 'CONFIRM' || action === 'START' || action === 'COMPLETE' || isReasonAction(action);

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
        ) : action === 'START' ? (
          <StartForm booking={booking} onDone={onClose} />
        ) : action === 'COMPLETE' ? (
          <CompleteForm booking={booking} onDone={onClose} />
        ) : action === 'REJECT' ? (
          <RejectForm booking={booking} />
        ) : (
          <CustomerReasonForm booking={booking} action={action} onDone={onClose} />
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

function CustomerReasonForm({
  booking,
  action,
  onDone,
}: {
  booking: Booking;
  action: Exclude<ReasonAction, 'REJECT'>;
  onDone: () => void;
}) {
  const mutation = useBookingAction(booking.id, action);
  return (
    <ReasonForm
      booking={booking}
      action={action}
      pending={mutation.isPending}
      send={async (body) => {
        await mutation.mutateAsync(body);
        onDone();
      }}
    />
  );
}

/** Turning a job down takes it away from the worker, so they go back to their list. */
function RejectForm({ booking }: { booking: Booking }) {
  const router = useRouter();
  const mutation = useRejectBooking(booking.id);
  return (
    <ReasonForm
      booking={booking}
      action="REJECT"
      pending={mutation.isPending || mutation.isSuccess}
      send={async (body) => {
        await mutation.mutateAsync(body);
        toast.success('কাজটা ফিরিয়ে দিয়েছেন। অ্যাডমিন অন্য মিস্ত্রী দেবেন।');
        router.replace('/jobs');
      }}
    />
  );
}

function ReasonForm({
  booking,
  action,
  pending,
  send,
}: {
  booking: Booking;
  action: ReasonAction;
  pending: boolean;
  /** Rejects with the api's error. */
  send: (body: { reason: string }) => Promise<void>;
}) {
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
      onSubmit={form.handleSubmit(async (body) => {
        setFormError(null);
        try {
          await send(body);
        } catch (failure) {
          const apiError = toApiError(failure);
          refreshOnConflict(apiError);
          const reason = apiError.fieldErrors().reason;
          if (reason) form.setError('reason', { type: 'server', message: reason });
          else setFormError(apiError.message);
        }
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
        disabled={pending}
      >
        {pending ? 'পাঠানো হচ্ছে…' : copy.submit}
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

/** Worker on arrival: photos of the problem before touching anything. */
function StartForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const mutation = useBookingAction(booking.id, 'START');
  const refreshOnConflict = useConflictRefresh(booking.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<StartFormValues>({
    resolver: zodResolver(startFormSchema),
    defaultValues: { photos: [] },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit(({ photos }) => {
        setFormError(null);
        mutation.mutate(
          { mediaKeys: photos.map((photo) => photo.key) },
          {
            onSuccess: onDone,
            onError: (failure) => {
              const apiError = toApiError(failure);
              refreshOnConflict(apiError);
              const photoError = Object.entries(apiError.fieldErrors()).find(([path]) =>
                path.startsWith('mediaKeys'),
              );
              if (photoError) form.setError('photos', { type: 'server', message: photoError[1] });
              else setFormError(apiError.message);
            },
          },
        );
      })}
    >
      <p className="text-muted-foreground">
        কাজ শুরুর আগে সমস্যার জায়গার ছবি তুলুন। পরে কোনো কথা উঠলে এই ছবি আপনাকে রক্ষা করবে।
      </p>
      <FormError message={formError} />
      <Controller
        control={form.control}
        name="photos"
        render={({ field, fieldState }) => (
          <PhotoListField
            label="কাজের আগের ছবি"
            purpose="BOOKING_BEFORE"
            value={field.value}
            onChange={(photos) => {
              field.onChange(photos);
              if (fieldState.error) void form.trigger('photos');
            }}
            max={BOOKING_MAX_PHOTOS}
            error={fieldState.error?.message}
          />
        )}
      />
      <Button
        type="submit"
        size="lg"
        variant="action"
        className="h-11 w-full sm:w-fit"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? 'পাঠানো হচ্ছে…' : 'কাজ শুরু করুন'}
      </Button>
    </form>
  );
}

/** Worker when done: the bill, photos of the finished work and an optional note. */
function CompleteForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const mutation = useBookingAction(booking.id, 'COMPLETE');
  const refreshOnConflict = useConflictRefresh(booking.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CompleteFormValues, unknown, CompleteFormData>({
    resolver: zodResolver(completeFormSchema),
    defaultValues: { amount: '', photos: [], note: '' },
    mode: 'onTouched',
  });
  const errors = form.formState.errors;
  const recheck = (name: 'amount' | 'note') => ({
    onChange: () => {
      if (form.getFieldState(name).error) void form.trigger(name);
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit((data) => {
        setFormError(null);
        mutation.mutate(toCompleteBody(data), {
          onSuccess: onDone,
          onError: (failure) => {
            const apiError = toApiError(failure);
            refreshOnConflict(apiError);
            const fields = { finalAmount: 'amount', mediaKeys: 'photos', note: 'note' } as const;
            let placed = false;
            for (const [path, message] of Object.entries(apiError.fieldErrors())) {
              const field = fields[path.split('.')[0] as keyof typeof fields];
              if (field) {
                form.setError(field, { type: 'server', message });
                placed = true;
              }
            }
            if (!placed) setFormError(apiError.message);
          },
        });
      })}
    >
      <p className="text-muted-foreground">
        গ্রাহককে যে বিল বলেছেন সেটাই লিখুন। গ্রাহক নিশ্চিত করলে এই বিলের ওপর প্ল্যাটফর্মের কমিশন হিসাব হবে।
      </p>
      <FormError message={formError} />
      <FormField id="amount" label="মোট বিল (টাকা)" error={errors.amount?.message}>
        <Input
          id="amount"
          inputMode="numeric"
          placeholder="যেমন: ১৫০০"
          className="h-11 sm:max-w-xs"
          aria-invalid={Boolean(errors.amount)}
          aria-describedby={describedBy('amount', errors.amount?.message)}
          {...form.register('amount', recheck('amount'))}
        />
      </FormField>
      <Controller
        control={form.control}
        name="photos"
        render={({ field, fieldState }) => (
          <PhotoListField
            label="কাজের পরের ছবি"
            purpose="BOOKING_AFTER"
            value={field.value}
            onChange={(photos) => {
              field.onChange(photos);
              if (fieldState.error) void form.trigger('photos');
            }}
            max={BOOKING_MAX_PHOTOS}
            error={fieldState.error?.message}
          />
        )}
      />
      <FormField id="note" label="কী কাজ করলেন (ইচ্ছা হলে)" error={errors.note?.message}>
        <Textarea
          id="note"
          rows={2}
          placeholder="যেমন: নতুন সুইচ বোর্ড লাগানো হয়েছে"
          aria-invalid={Boolean(errors.note)}
          aria-describedby={describedBy('note', errors.note?.message)}
          {...form.register('note', recheck('note'))}
        />
      </FormField>
      <Button
        type="submit"
        size="lg"
        variant="action"
        className="h-11 w-full sm:w-fit"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? 'পাঠানো হচ্ছে…' : 'কাজ সম্পন্ন করুন'}
      </Button>
    </form>
  );
}
