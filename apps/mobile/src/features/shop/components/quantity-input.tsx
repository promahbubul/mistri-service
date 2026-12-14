import { ORDER_MAX_QUANTITY, toBanglaDigits } from '@/contracts';
import { Minus, Plus, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { toAsciiDigits } from '@/features/commissions/schemas';
import { colors, MIN_TOUCH_SIZE, radius, spacing, textVariants } from '@/theme';

/** − 2 +, and the number can be typed too (20 metres of wire). Bangla or English digits. */
export function QuantityInput({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
}) {
  // What is in the box while typing; null = show the value.
  const [draft, setDraft] = useState<string | null>(null);
  const step = (next: number) => {
    setDraft(null);
    onChange(next);
  };

  return (
    <View style={styles.row}>
      <StepButton
        icon={Minus}
        label={`${label}: কমান`}
        disabled={value <= 1}
        onPress={() => step(value - 1)}
      />
      <TextInput
        accessibilityLabel={label}
        keyboardType="number-pad"
        maxLength={3}
        selectTextOnFocus
        value={draft ?? toBanglaDigits(value)}
        // Counted on every key: a button can be pressed without leaving the box first.
        onChangeText={(text) => {
          const typed = Number(toAsciiDigits(text));
          if (!Number.isInteger(typed) || typed < 1) {
            setDraft(text);
            return;
          }
          const next = Math.min(typed, ORDER_MAX_QUANTITY);
          setDraft(next === typed ? text : toBanglaDigits(next));
          if (next !== value) onChange(next);
        }}
        onBlur={() => setDraft(null)}
        style={styles.input}
      />
      <StepButton
        icon={Plus}
        label={`${label}: বাড়ান`}
        disabled={value >= ORDER_MAX_QUANTITY}
        onPress={() => step(value + 1)}
      />
    </View>
  );
}

function StepButton({
  icon: Icon,
  label,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Icon size={18} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  step: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  input: {
    ...textVariants.body,
    width: 56,
    height: MIN_TOUCH_SIZE,
    paddingVertical: 0,
    textAlign: 'center',
    color: colors.text,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
});
