import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';

export interface ConfirmSheetField {
  label: string;
  placeholder?: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  maxLength: number;
}

/**
 * A step that cannot be undone: what it means, an optional reason, and one button to confirm.
 * Closing the sheet is the way back.
 */
export function ConfirmSheet({
  title,
  children,
  field,
  confirm,
  danger = false,
  pending,
  formError,
  onConfirm,
  onClose,
}: {
  title: string;
  /** What will happen, in plain words. */
  children: ReactNode;
  field?: ConfirmSheetField;
  confirm: string;
  danger?: boolean;
  pending: boolean;
  formError?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      visible
      title={title}
      onClose={onClose}
      footer={
        <View style={styles.flex}>
          <Button
            title={confirm}
            variant={danger ? 'danger' : 'primary'}
            fullWidth
            loading={pending}
            onPress={onConfirm}
          />
        </View>
      }
    >
      {children}
      {field ? (
        <TextField
          label={field.label}
          placeholder={field.placeholder}
          hint={field.hint}
          value={field.value}
          onChangeText={field.onChange}
          error={field.error}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          maxLength={field.maxLength}
        />
      ) : null}
      <FormError message={formError} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
