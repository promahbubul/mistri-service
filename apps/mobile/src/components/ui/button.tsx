import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { colors, MIN_TOUCH_SIZE, radius, spacing, type ColorName } from '@/theme';

import { Text } from './text';

type ButtonVariant = 'primary' | 'action' | 'outline' | 'danger' | 'ghost';

const VARIANTS: Record<
  ButtonVariant,
  { background: ColorName | null; text: ColorName; border: ColorName | null }
> = {
  primary: { background: 'primary', text: 'primaryForeground', border: null },
  action: { background: 'action', text: 'actionForeground', border: null },
  outline: { background: 'card', text: 'text', border: 'border' },
  danger: { background: 'danger', text: 'dangerForeground', border: null },
  ghost: { background: null, text: 'primary', border: null },
};

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: ButtonVariant;
  /** Shows a spinner and blocks presses (e.g. while a request is running). */
  loading?: boolean;
  /** Icon shown before the title. */
  icon?: ReactNode;
  fullWidth?: boolean;
}

export function Button({
  title,
  variant = 'primary',
  loading = false,
  disabled,
  icon,
  fullWidth = false,
  ...props
}: ButtonProps) {
  const style = VARIANTS[variant];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        fullWidth && styles.fullWidth,
        style.background && { backgroundColor: colors[style.background] },
        style.border && { borderWidth: 1, borderColor: colors[style.border] },
        pressed && styles.pressed,
        isDisabled && styles.disabled,
      ]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={colors[style.text]} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text variant="label" weight="semibold" color={style.text}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH_SIZE,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  fullWidth: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
