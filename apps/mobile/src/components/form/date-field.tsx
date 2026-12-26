import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Text } from '@/components/ui/text';
import { formatDate, toBanglaDigits } from '@/lib/format';
import { toAsciiDigits } from '@/lib/search';
import { colors, MIN_TOUCH_SIZE, radius, spacing, textVariants } from '@/theme';

import { TextField } from './text-field';

const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" → that day at local midnight, the way the native picker holds days. */
function toDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? new Date(+match[1]!, +match[2]! - 1, +match[3]!) : undefined;
}

/** A picked day (local) → "YYYY-MM-DD". */
const toValue = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export interface DateFieldProps {
  label: string;
  /** "YYYY-MM-DD", or "" for no date. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
}

/**
 * A date field that opens the phone's own calendar (@react-native-community/datetimepicker).
 * The picker has no web version, so on web (development only) the date is typed instead.
 */
export function DateField({ label, value, onChange, error, disabled }: DateFieldProps) {
  const [iosOpen, setIosOpen] = useState(false);
  const selected = toDate(value) ?? new Date();

  if (Platform.OS === 'web') {
    return (
      <TextField
        label={label}
        placeholder="২০২৬-১২-০১"
        value={toBanglaDigits(value)}
        error={error}
        editable={!disabled}
        onChangeText={(text) => onChange(toAsciiDigits(text).trim())}
      />
    );
  }

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: selected,
        mode: 'date',
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(toValue(date));
        },
      });
    } else {
      setIosOpen(true);
    }
  };

  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={error}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={open}
        style={[styles.box, error ? styles.boxError : null, disabled && styles.disabled]}
      >
        <CalendarDays size={20} color={colors.textMuted} />
        <Text style={[styles.value, !value && styles.placeholder]}>
          {value ? formatDate(`${value}T00:00:00Z`) : 'তারিখ বাছুন'}
        </Text>
      </Pressable>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      {Platform.OS === 'ios' ? (
        <BottomSheet visible={iosOpen} title={label} onClose={() => setIosOpen(false)}>
          <DateTimePicker
            value={selected}
            mode="date"
            display="inline"
            accentColor={colors.primary}
            onChange={(event, date) => {
              if (event.type === 'set' && date) onChange(toValue(date));
              setIosOpen(false);
            }}
          />
        </BottomSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  box: {
    minHeight: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  boxError: { borderColor: colors.danger },
  disabled: { opacity: 0.5 },
  value: { ...textVariants.body, flex: 1, color: colors.text },
  placeholder: { color: colors.textMuted },
});
