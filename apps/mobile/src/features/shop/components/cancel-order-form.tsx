import { cancelOrderBodySchema, isMobileWallet, type Order } from '@/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { colors, spacing } from '@/theme';

import { useCancelOrder } from '../hooks';

/** The buyer may cancel until the admin confirms; the reason is required. */
export function CancelOrderForm({ order, onClose }: { order: Order; onClose: () => void }) {
  const cancel = useCancelOrder(order.id);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setError } = useForm({
    resolver: zodResolver(cancelOrderBodySchema),
    defaultValues: { reason: '' },
    mode: 'onTouched',
  });

  const submit = handleSubmit((body) => {
    setFormError(null);
    cancel.mutate(body, {
      onSuccess: onClose,
      onError: (error) => setFormError(applyApiError(error, ['reason'], setError)),
    });
  });

  return (
    <Card style={styles.card}>
      <Text variant="heading">অর্ডার বাতিল করবেন?</Text>
      <Text color="textMuted">
        বাতিল করলে আর ফেরানো যাবে না।
        {isMobileWallet(order.paymentMethod)
          ? ' টাকা পাঠিয়ে থাকলে অ্যাডমিন মিলিয়ে দেখে ফেরত দেবেন।'
          : ''}
      </Text>
      <FormError message={formError} />
      <FormTextField
        control={control}
        name="reason"
        label="কেন বাতিল করছেন"
        placeholder="যেমন: ভুল জিনিস অর্ডার দিয়েছি"
        multiline
        textAlignVertical="top"
        numberOfLines={3}
      />
      <Button
        title="হ্যাঁ, বাতিল করুন"
        variant="danger"
        fullWidth
        loading={cancel.isPending}
        onPress={() => void submit()}
      />
      <Button
        title="না, রেখে দিন"
        variant="outline"
        fullWidth
        disabled={cancel.isPending}
        onPress={onClose}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, borderWidth: 1, borderColor: colors.danger },
});
