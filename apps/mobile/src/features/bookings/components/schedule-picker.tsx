import { BOOKING_MIN_LEAD_MINUTES, toBanglaDigits } from '@mistri/shared';
import { useState } from 'react';
import { useController } from 'react-hook-form';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme';

import { dayOptions, timeOptions } from '../schedule';
import type { BookingControl } from '../schemas';

/** Day chips (scroll sideways), then the half-hour slots of that day. */
export function SchedulePicker({ control }: { control: BookingControl }) {
  // The clock when the form opened, so the slots do not change while the customer is choosing.
  // The form checks the real time again on submit.
  const [now] = useState(() => new Date());
  const day = useController({ control, name: 'day' });
  const time = useController({ control, name: 'time' });
  const slots = day.field.value ? timeOptions(day.field.value, now) : [];

  return (
    <View style={styles.block}>
      <Text variant="label">কোন দিন?</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {dayOptions(now).map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={day.field.value === option.value}
            onPress={() => {
              day.field.onChange(option.value);
              day.field.onBlur();
              // A time picked for another day may not exist (or be too soon) on this one.
              const same = timeOptions(option.value, now).find(
                (slot) => slot.value === time.field.value,
              );
              if (!same || same.disabled) time.field.onChange('');
            }}
          />
        ))}
      </ScrollView>
      {day.fieldState.error ? (
        <Text variant="caption" color="danger">
          {day.fieldState.error.message}
        </Text>
      ) : null}
      {day.field.value ? (
        <>
          <Text variant="label">কয়টায়?</Text>
          {slots.every((slot) => slot.disabled) ? (
            <Text color="textMuted">এই দিনে আর সময় নেই। পরের কোনো দিন বাছুন।</Text>
          ) : (
            <View style={styles.wrap}>
              {slots.map((slot) => (
                <Chip
                  key={slot.value}
                  label={slot.label}
                  selected={time.field.value === slot.value}
                  disabled={slot.disabled}
                  onPress={() => {
                    time.field.onChange(slot.value);
                    time.field.onBlur();
                  }}
                />
              ))}
            </View>
          )}
        </>
      ) : null}
      <Text variant="caption" color={time.fieldState.error ? 'danger' : 'textMuted'}>
        {time.fieldState.error?.message ??
          `এখন থেকে অন্তত ${toBanglaDigits(BOOKING_MIN_LEAD_MINUTES)} মিনিট পরের সময় বাছুন, যাতে অ্যাডমিন মিস্ত্রী ঠিক করতে পারেন।`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  row: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
