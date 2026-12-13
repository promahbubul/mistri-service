'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { describedBy, FormField } from '@/components/form/form-field';
import { FormError } from '@/components/form/form-error';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';

import { applyApiError } from '../errors';
import { useChangePassword } from '../hooks';
import { pathAfterSignIn } from '../navigation';
import { changePasswordFormSchema, type ChangePasswordForm as FormValues } from '../schemas';

const FIELDS = [
  { name: 'currentPassword', label: 'বর্তমান পাসওয়ার্ড', autoComplete: 'current-password' },
  { name: 'newPassword', label: 'নতুন পাসওয়ার্ড', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'নতুন পাসওয়ার্ড আবার লিখুন', autoComplete: 'new-password' },
] as const;

export function ChangePasswordForm() {
  const router = useRouter();
  // Stays true until the next page has rendered, so the button cannot be pressed twice.
  const [navigating, startNavigation] = useTransition();
  const changePassword = useChangePassword();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(({ currentPassword, newPassword }) => {
    setFormError(null);
    changePassword.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: ({ user }) => {
          toast.success('পাসওয়ার্ড বদলানো হয়েছে');
          startNavigation(() => router.replace(pathAfterSignIn(user)));
        },
        onError: (error) =>
          setFormError(applyApiError(error, ['currentPassword', 'newPassword'], setError)),
      },
    );
  });

  const busy = changePassword.isPending || navigating;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormError message={formError} />
      {FIELDS.map(({ name, label, autoComplete }) => {
        const message = errors[name]?.message;
        return (
          <FormField key={name} id={name} label={label} error={message}>
            <PasswordInput
              id={name}
              autoComplete={autoComplete}
              className="h-11"
              aria-invalid={Boolean(message)}
              aria-describedby={describedBy(name, message)}
              {...register(name)}
            />
          </FormField>
        );
      })}
      <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
        {busy ? 'বদলানো হচ্ছে…' : 'পাসওয়ার্ড বদলান'}
      </Button>
    </form>
  );
}
