import { zodResolver } from '@hookform/resolvers/zod';
import { deleteMeBodySchema, type DeleteMeBody } from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';

import { applyApiError } from '../errors';
import { useDeleteAccount } from '../hooks';

/**
 * "অ্যাকাউন্ট মুছে ফেলুন" (Play Store rule): says what goes and what stays, asks the password,
 * then signs out. Open bookings, orders or commission dues stop it (the api explains which).
 */
export function DeleteAccountForm() {
  const deleteAccount = useDeleteAccount();
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setError } = useForm<DeleteMeBody>({
    resolver: zodResolver(deleteMeBodySchema),
    defaultValues: { password: '' },
  });

  const onSubmit = handleSubmit((body) => {
    setFormError(null);
    deleteAccount.mutate(body, {
      onError: (error) => setFormError(applyApiError(error, ['password'], setError)),
    });
  });

  return (
    <>
      <Card>
        <Text weight="semibold">যা মুছে যাবে</Text>
        <Text color="textMuted">
          আপনার নাম, মোবাইল নম্বর, ছবি আর পাসওয়ার্ড। সব ফোন থেকে লগআউট হবে।
        </Text>
        <Text weight="semibold">যা থেকে যাবে</Text>
        <Text color="textMuted">
          আগের বুকিং, রিভিউ আর টাকার হিসাব (আইন ও হিসাবের জন্য)। একই নম্বরে পরে আবার অ্যাকাউন্ট খোলা
          যাবে।
        </Text>
      </Card>
      <FormError message={formError} />
      <FormTextField
        control={control}
        name="password"
        label="নিশ্চিত করতে পাসওয়ার্ড দিন"
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={() => void onSubmit()}
      />
      <Button
        title="অ্যাকাউন্ট মুছে ফেলুন"
        variant="danger"
        fullWidth
        loading={deleteAccount.isPending}
        onPress={() => void onSubmit()}
      />
    </>
  );
}
