import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { TextInputInstance } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';

import { applyApiError } from '../errors';
import { useChangePassword } from '../hooks';
import { changePasswordFormSchema, type ChangePasswordForm as FormValues } from '../schemas';

export function ChangePasswordForm({ onDone }: { onDone: () => void }) {
  const changePassword = useChangePassword();
  const [formError, setFormError] = useState<string | null>(null);
  const newRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);
  const { control, handleSubmit, setError } = useForm<FormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(({ currentPassword, newPassword }) => {
    setFormError(null);
    changePassword.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: onDone,
        onError: (error) =>
          setFormError(applyApiError(error, ['currentPassword', 'newPassword'], setError)),
      },
    );
  });

  return (
    <>
      <FormError message={formError} />
      <FormTextField
        control={control}
        name="currentPassword"
        label="বর্তমান পাসওয়ার্ড"
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="next"
        onSubmitEditing={() => newRef.current?.focus()}
      />
      <FormTextField
        control={control}
        name="newPassword"
        label="নতুন পাসওয়ার্ড"
        hint="কমপক্ষে ৬ অক্ষর"
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        inputRef={newRef}
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <FormTextField
        control={control}
        name="confirmPassword"
        label="নতুন পাসওয়ার্ড আবার লিখুন"
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        inputRef={confirmRef}
        onSubmitEditing={() => void onSubmit()}
      />
      <Button
        title="পাসওয়ার্ড বদলান"
        fullWidth
        loading={changePassword.isPending}
        onPress={() => void onSubmit()}
      />
    </>
  );
}
