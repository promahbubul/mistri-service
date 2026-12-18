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
} from '@/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { toApiError, type ApiError } from '@/lib/api-error';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';

import { bookingQueryKeys, useBookingAction, useRejectBooking } from '../hooks';
import {
  completeFormSchema,
  startFormSchema,
  toCompleteBody,
  type CompleteFormData,
  type CompleteFormValues,
  type StartFormValues,
} from '../schemas';

import { PhotoListField } from './photo-list-field';

/** Actions that ask for a reason, with what the sheet says about them. */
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
export type ReasonAction = keyof typeof REASON_ACTIONS;
type CustomerPaymentMethod = (typeof CUSTOMER_PAYMENT_METHODS)[number];

export const isReasonAction = (action: BookingAction): action is ReasonAction =>
  action in REASON_ACTIONS;

/** Actions that open a sheet. ACCEPT needs nothing and runs straight from its button. */
export type SheetAction = 'CONFIRM' | 'START' | 'COMPLETE' | ReasonAction;
export const isSheetAction = (action: BookingAction): action is SheetAction =>
  action === 'CONFIRM' || action === 'START' || action === 'COMPLETE' || isReasonAction(action);

/** A bottom sheet for one action on a booking. Closes itself once the action went through. */
export function ActionSheet({
  booking,
  action,
  onClose,
}: {
  booking: Booking;
  action: SheetAction;
  onClose: () => void;
}) {
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        // Android draws edge to edge: the window does not shrink for the keyboard there either.
        behavior="padding"
      >
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="বন্ধ করুন" onPress={onClose} />
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.head}>
            <Text variant="heading" style={styles.flex}>
              {BOOKING_ACTION_LABELS[action]}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="বন্ধ করুন"
              onPress={onClose}
              style={styles.close}
            >
              <X size={22} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {action === 'CONFIRM' ? (
              <ConfirmForm booking={booking} onDone={onClose} />
            ) : action === 'START' ? (
              <StartForm booking={booking} onDone={onClose} />
            ) : action === 'COMPLETE' ? (
              <CompleteForm booking={booking} onDone={onClose} />
            ) : action === 'REJECT' ? (
              <RejectForm booking={booking} onDone={onClose} />
            ) : (
              <CustomerReasonForm booking={booking} action={action} onDone={onClose} />
            )}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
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

/** Turning a job down takes it away from the worker, so they go back to where they came from. */
function RejectForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const mutation = useRejectBooking(booking.id);
  return (
    <ReasonForm
      booking={booking}
      action="REJECT"
      pending={mutation.isPending || mutation.isSuccess}
      send={async (body) => {
        await mutation.mutateAsync(body);
        onDone();
        if (router.canGoBack()) router.back();
        else router.replace('/jobs');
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
  const { control, handleSubmit, setError } = useForm({
    resolver: zodResolver(bookingReasonBodySchema),
    defaultValues: { reason: '' },
    mode: 'onTouched',
  });
  const copy = REASON_ACTIONS[action];

  const submit = handleSubmit(async (body) => {
    setFormError(null);
    try {
      await send(body);
    } catch (error) {
      const apiError = toApiError(error);
      refreshOnConflict(apiError);
      const reason = apiError.fieldErrors().reason;
      if (reason) setError('reason', { type: 'server', message: reason });
      else setFormError(apiError.message);
    }
  });

  return (
    <>
      <Text color="textMuted">{copy.intro}</Text>
      <FormError message={formError} />
      <FormTextField
        control={control}
        name="reason"
        label="কারণ"
        placeholder={copy.placeholder}
        multiline
        textAlignVertical="top"
        numberOfLines={3}
      />
      <Button
        title={copy.submit}
        variant={action === 'DISPUTE' ? 'action' : 'danger'}
        fullWidth
        loading={pending}
        onPress={() => void submit()}
      />
    </>
  );
}

function ConfirmForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const mutation = useBookingAction(booking.id, 'CONFIRM');
  const refreshOnConflict = useConflictRefresh(booking.id);
  const [method, setMethod] = useState<CustomerPaymentMethod | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const send = () => {
    if (!method) {
      setMessage('কীভাবে টাকা দিয়েছেন, বাছুন');
      return;
    }
    setMessage(null);
    mutation.mutate(
      { paymentMethod: method },
      {
        onSuccess: onDone,
        onError: (error) => {
          const apiError = toApiError(error);
          refreshOnConflict(apiError);
          setMessage(apiError.message);
        },
      },
    );
  };

  return (
    <>
      {booking.finalAmount !== null ? (
        <Note>
          <Text color="textMuted">মিস্ত্রীর বিল</Text>
          <Text variant="title" color="primary">
            {formatTaka(booking.finalAmount)}
          </Text>
        </Note>
      ) : null}
      <Text color="textMuted">
        কাজ ঠিকমতো হয়েছে আর মিস্ত্রীকে টাকা দিয়েছেন? তাহলে নিশ্চিত করুন। সমস্যা থাকলে বন্ধ করে
        &quot;অভিযোগ করুন&quot; চাপুন।
      </Text>
      <Text variant="label">কীভাবে টাকা দিয়েছেন?</Text>
      <View style={styles.wrap}>
        {CUSTOMER_PAYMENT_METHODS.map((value) => (
          <Chip
            key={value}
            label={PAYMENT_METHOD_LABELS[value]}
            selected={method === value}
            onPress={() => {
              setMethod(value);
              setMessage(null);
            }}
          />
        ))}
      </View>
      {message ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
      <Button
        title="কাজ নিশ্চিত করুন"
        variant="action"
        fullWidth
        loading={mutation.isPending}
        onPress={send}
      />
    </>
  );
}

/** Worker on arrival: photos of the problem before touching anything. */
function StartForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const mutation = useBookingAction(booking.id, 'START');
  const refreshOnConflict = useConflictRefresh(booking.id);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setError } = useForm<StartFormValues>({
    resolver: zodResolver(startFormSchema),
    defaultValues: { photos: [] },
  });

  const send = handleSubmit(({ photos }) => {
    setFormError(null);
    mutation.mutate(
      { mediaKeys: photos.map((photo) => photo.key) },
      {
        onSuccess: onDone,
        onError: (error) => {
          const apiError = toApiError(error);
          refreshOnConflict(apiError);
          const photoError = Object.entries(apiError.fieldErrors()).find(([path]) =>
            path.startsWith('mediaKeys'),
          );
          if (photoError) setError('photos', { type: 'server', message: photoError[1] });
          else setFormError(apiError.message);
        },
      },
    );
  });

  return (
    <>
      <Text color="textMuted">
        কাজ শুরুর আগে সমস্যার জায়গার ছবি তুলুন। পরে কোনো কথা উঠলে এই ছবি আপনাকে রক্ষা করবে।
      </Text>
      <FormError message={formError} />
      <Controller
        control={control}
        name="photos"
        render={({ field, fieldState }) => (
          <PhotoListField
            label="কাজের আগের ছবি"
            purpose="BOOKING_BEFORE"
            value={field.value}
            onChange={field.onChange}
            max={BOOKING_MAX_PHOTOS}
            error={fieldState.error?.message}
          />
        )}
      />
      <Button
        title="কাজ শুরু করুন"
        variant="action"
        fullWidth
        loading={mutation.isPending}
        onPress={() => void send()}
      />
    </>
  );
}

/** Worker when done: the bill, photos of the finished work and an optional note. */
function CompleteForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const mutation = useBookingAction(booking.id, 'COMPLETE');
  const refreshOnConflict = useConflictRefresh(booking.id);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setError } = useForm<
    CompleteFormValues,
    unknown,
    CompleteFormData
  >({
    resolver: zodResolver(completeFormSchema),
    defaultValues: { amount: '', photos: [], note: '' },
    mode: 'onTouched',
  });

  const send = handleSubmit((data) => {
    setFormError(null);
    mutation.mutate(toCompleteBody(data), {
      onSuccess: onDone,
      onError: (error) => {
        const apiError = toApiError(error);
        refreshOnConflict(apiError);
        const fields = { finalAmount: 'amount', mediaKeys: 'photos', note: 'note' } as const;
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = fields[path.split('.')[0] as keyof typeof fields];
          if (field) {
            setError(field, { type: 'server', message });
            placed = true;
          }
        }
        if (!placed) setFormError(apiError.message);
      },
    });
  });

  return (
    <>
      <Text color="textMuted">
        গ্রাহককে যে বিল বলেছেন সেটাই লিখুন। গ্রাহক নিশ্চিত করলে এই বিলের ওপর প্ল্যাটফর্মের কমিশন হিসাব হবে।
      </Text>
      <FormError message={formError} />
      <FormTextField
        control={control}
        name="amount"
        label="মোট বিল (টাকা)"
        placeholder="যেমন: ১৫০০"
        keyboardType="number-pad"
      />
      <Controller
        control={control}
        name="photos"
        render={({ field, fieldState }) => (
          <PhotoListField
            label="কাজের পরের ছবি"
            purpose="BOOKING_AFTER"
            value={field.value}
            onChange={field.onChange}
            max={BOOKING_MAX_PHOTOS}
            error={fieldState.error?.message}
          />
        )}
      />
      <FormTextField
        control={control}
        name="note"
        label="কী কাজ করলেন (ইচ্ছা হলে)"
        placeholder="যেমন: নতুন সুইচ বোর্ড লাগানো হয়েছে"
        multiline
        textAlignVertical="top"
        numberOfLines={2}
      />
      <Button
        title="কাজ সম্পন্ন করুন"
        variant="action"
        fullWidth
        loading={mutation.isPending}
        onPress={() => void send()}
      />
    </>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <View style={styles.note}>{children}</View>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  flex: { flex: 1 },
  close: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: spacing.md, gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: {
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
});
