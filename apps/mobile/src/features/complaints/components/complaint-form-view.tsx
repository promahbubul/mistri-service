import { COMPLAINT_DESCRIPTION_MAX_LENGTH } from '@/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useBooking, useRecentBookings } from '@/features/bookings/hooks';
import { applyApiError } from '@/features/auth/errors';
import { toApiError } from '@/lib/api-error';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';

import {
  bookingOption,
  complaintFormSchema,
  toComplaintBody,
  type ComplaintFormValues,
} from '../complaints';
import { useCreateComplaint } from '../hooks';

const BOOKINGS_SHOWN = 5;

/** A new complaint, about the booking it was opened from, another one, or none. */
export function ComplaintFormView({ bookingId = '' }: { bookingId?: string }) {
  const create = useCreateComplaint();
  const [formError, setFormError] = useState<string | null>(null);
  const [alreadyOpen, setAlreadyOpen] = useState(false);
  const { control, handleSubmit, setError } = useForm<ComplaintFormValues>({
    resolver: zodResolver(complaintFormSchema),
    defaultValues: { bookingId, description: '' },
    mode: 'onTouched',
  });
  // From the list the form goes back to it; from a booking the list takes the form's place.
  const openList = () => {
    if (bookingId) router.replace('/complaints');
    else router.dismissTo('/complaints');
  };

  const submit = handleSubmit((values) => {
    setFormError(null);
    setAlreadyOpen(false);
    create.mutate(toComplaintBody(values), {
      onSuccess: openList,
      onError: (error) => {
        setAlreadyOpen(toApiError(error).code === 'COMPLAINT_ALREADY_OPEN');
        setFormError(applyApiError(error, ['description'], setError));
      },
    });
  });

  return (
    <Screen edges={['top', 'bottom']}>
      <BackButton fallback="/complaints" />
      <Text variant="title" accessibilityRole="header">
        অভিযোগ করুন
      </Text>
      <Card style={styles.card}>
        <Controller
          control={control}
          name="bookingId"
          render={({ field }) => (
            <BookingField openedFrom={bookingId} value={field.value} onChange={field.onChange} />
          )}
        />
        <FormTextField
          control={control}
          name="description"
          label="কী সমস্যা হয়েছে"
          hint="কবে, কী হয়েছে আর আপনি কী চান, লিখুন। কারও NID বা পাসওয়ার্ড লিখবেন না।"
          multiline
          textAlignVertical="top"
          numberOfLines={6}
          maxLength={COMPLAINT_DESCRIPTION_MAX_LENGTH}
        />
        <FormError message={formError} />
        {alreadyOpen ? (
          <>
            <Text>নতুন করে লেখার দরকার নেই, অ্যাডমিন আগেরটা দেখছেন।</Text>
            <Button title="আগের অভিযোগ দেখুন" variant="outline" fullWidth onPress={openList} />
          </>
        ) : null}
        <Button
          title="অভিযোগ পাঠান"
          variant="action"
          fullWidth
          loading={create.isPending}
          onPress={() => void submit()}
        />
      </Card>
    </Screen>
  );
}

/** Which booking it is about. Without the list a general complaint can still be sent. */
function BookingField({
  openedFrom,
  value,
  onChange,
}: {
  openedFrom: string;
  value: string;
  onChange: (bookingId: string) => void;
}) {
  const recent = useRecentBookings();
  if (recent.isPending) {
    return <ActivityIndicator color={colors.primary} accessibilityLabel="আপনার বুকিং আনা হচ্ছে" />;
  }
  // 403: a worker who is not approved yet has no bookings.
  if (recent.isError && toApiError(recent.error).status === 403) return null;
  const bookings = (recent.data ?? []).filter(
    (booking, i) => i < BOOKINGS_SHOWN || booking.id === openedFrom,
  );
  const older = openedFrom !== '' && !bookings.some((booking) => booking.id === openedFrom);
  return (
    <View style={styles.field} accessibilityRole="radiogroup">
      <Text variant="label">কোন বুকিং নিয়ে</Text>
      <Option label="কোনো বুকিং নিয়ে নয়" selected={value === ''} onPress={() => onChange('')} />
      {older ? (
        <OlderBooking
          id={openedFrom}
          selected={value === openedFrom}
          onPress={() => onChange(openedFrom)}
        />
      ) : null}
      {bookings.map((booking) => (
        <Option
          key={booking.id}
          label={bookingOption(booking)}
          selected={value === booking.id}
          onPress={() => onChange(booking.id)}
        />
      ))}
      <Text variant="caption" color="textMuted">
        {recent.isError
          ? 'আপনার বুকিংয়ের তালিকা আনা যায়নি।'
          : 'আরও পুরনো কাজের জন্য সেই বুকিংয়ের পাতা থেকে "সমস্যা জানান" চাপুন।'}
      </Text>
    </View>
  );
}

/** The booking the form was opened from, when it is too old for the list. */
function OlderBooking({ id, ...option }: { id: string; selected: boolean; onPress: () => void }) {
  const booking = useBooking(id);
  return (
    <Option label={booking.data ? bookingOption(booking.data) : 'যে বুকিং থেকে এলেন'} {...option} />
  );
}

function Option({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.option, selected && styles.selected]}
    >
      <View style={[styles.radio, selected && styles.radioOn]} />
      <Text variant="label" style={styles.flex}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  field: { gap: spacing.xs },
  flex: { flex: 1 },
  option: {
    minHeight: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  radio: {
    width: 18,
    height: 18,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.textMuted,
  },
  radioOn: { borderWidth: 6, borderColor: colors.primary },
});
