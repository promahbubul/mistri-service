'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { loginBodySchema } from '@mistri/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { describedBy, FormField } from '@/components/form/form-field';
import { FormError } from '@/components/form/form-error';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { applyApiError } from '../errors';
import { useLogin } from '../hooks';
import { pathAfterSignIn } from '../navigation';

type LoginForm = z.input<typeof loginBodySchema>;

export function LoginForm() {
  const router = useRouter();
  // Stays true until the next page has rendered, so the button cannot be pressed twice.
  const [navigating, startNavigation] = useTransition();
  const next = useSearchParams().get('next');
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginForm, unknown, z.output<typeof loginBodySchema>>({
    resolver: zodResolver(loginBodySchema),
    defaultValues: { phone: '', password: '' },
  });

  const onSubmit = handleSubmit((body) => {
    setFormError(null);
    login.mutate(body, {
      onSuccess: ({ user }) =>
        startNavigation(() => {
          router.replace(pathAfterSignIn(user, next));
          // A link pressed while signed out is remembered as "goes to /login", and would lead
          // straight back here. This forgets it; proxy.ts then sends them on to ?next=.
          router.refresh();
        }),
      onError: (error) => setFormError(applyApiError(error, ['phone', 'password'], setError)),
    });
  });

  const busy = login.isPending || navigating;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormError message={formError} />
      <FormField id="phone" label="মোবাইল নম্বর" error={errors.phone?.message}>
        <Input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="01XXXXXXXXX"
          className="h-11"
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={describedBy('phone', errors.phone?.message)}
          {...register('phone')}
        />
      </FormField>
      <FormField id="password" label="পাসওয়ার্ড" error={errors.password?.message}>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          className="h-11"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={describedBy('password', errors.password?.message)}
          {...register('password')}
        />
      </FormField>
      <div className="-mt-1 text-right text-sm">
        <Link href="/forgot-password" className="text-primary underline-offset-4 hover:underline">
          পাসওয়ার্ড ভুলে গেছেন?
        </Link>
      </div>
      <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
        {busy ? 'লগইন হচ্ছে…' : 'লগইন'}
      </Button>
    </form>
  );
}
