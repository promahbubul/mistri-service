import { Eye, EyeOff } from 'lucide-react-native';
import { useState, type Ref, type RefObject } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

import { Text } from '@/components/ui/text';
import { colors, MIN_TOUCH_SIZE, radius, spacing, textVariants } from '@/theme';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'secureTextEntry'> {
  label: string;
  /** Validation message (Bangla). */
  error?: string;
  hint?: string;
  /** Password field: hidden text with a show/hide button. */
  secure?: boolean;
  ref?: Ref<TextInputInstance>;
}

/** Label + input + message, with a large touch area for phones. */
export function TextField({ label, error, hint, secure = false, ref, ...props }: TextFieldProps) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const message = error ?? hint;

  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <View style={[styles.box, focused && styles.boxFocused, error ? styles.boxError : null]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={message}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secure && !visible}
          style={styles.input}
          {...props}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="পাসওয়ার্ড দেখান"
            accessibilityState={{ selected: visible }}
            onPress={() => setVisible((v) => !v)}
            style={styles.eye}
            hitSlop={4}
          >
            {visible ? (
              <EyeOff size={20} color={colors.textMuted} />
            ) : (
              <Eye size={20} color={colors.textMuted} />
            )}
          </Pressable>
        ) : null}
      </View>
      {message ? (
        <Text variant="caption" color={error ? 'danger' : 'textMuted'}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

/** TextField wired to react-hook-form. */
export function FormTextField<T extends FieldValues, TOutput = T>({
  control,
  name,
  inputRef,
  ...props
}: Omit<TextFieldProps, 'value' | 'onChangeText' | 'error' | 'ref'> & {
  /** TOutput: what the resolver turns the values into (e.g. text → number). */
  control: Control<T, unknown, TOutput>;
  name: FieldPath<T>;
  /** To move focus here from the previous field. */
  inputRef?: RefObject<TextInputInstance | null>;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          {...props}
          value={typeof field.value === 'string' ? field.value : ''}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          ref={(input: TextInputInstance | null) => {
            field.ref(input);
            if (inputRef) inputRef.current = input;
          }}
          error={fieldState.error?.message}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  box: {
    minHeight: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  boxFocused: { borderColor: colors.primary },
  boxError: { borderColor: colors.danger },
  input: {
    flex: 1,
    ...textVariants.body,
    fontSize: 16,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  eye: {
    width: MIN_TOUCH_SIZE,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
