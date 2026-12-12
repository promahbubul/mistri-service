'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { registerBodySchema } from '@mistri/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { describedBy, FormField } from '@/components/form/form-field';
import { FormError } from '@/components/form/form-error';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { applyApiError } from '../errors';
import { useRegister } from '../hooks';

type RegisterForm = z.input<typeof registerBodySchema>;

/** Creates a customer account; becoming a worker is offered on /welcome next. */
export function RegisterForm() {
  const router = useRouter();
  // Stays true until the next page has rendered, so the button cannot be pressed twice.
  const [navigating, startNavigation] = useTransition();
  const registerUser = useRegister();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterForm, unknown, z.output<typeof registerBodySchema>>({
    resolver: zodResolver(registerBodySchema),
    defaultValues: { name: '', phone: '', password: '' },
  });

  const onSubmit = handleSubmit((body) => {
    setFormError(null);
    registerUser.mutate(body, {
      onSuccess: () => startNavigation(() => router.replace('/welcome')),
      onError: (error) =>
        setFormError(applyApiError(error, ['name', 'phone', 'password'], setError)),
    });
  });

  const busy = registerUser.isPending || navigating;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormError message={formError} />
      <FormField id="name" label="আপনার নাম" error={errors.name?.message}>
        <Input
          id="name"
          autoComplete="name"
          className="h-11"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={describedBy('name', errors.name?.message)}
          {...register('name')}
        />
      </FormField>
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
      <FormField
        id="password"
        label="পাসওয়ার্ড"
        error={errors.password?.message}
        hint="কমপক্ষে ৬ অক্ষর"
      >
        <PasswordInput
          id="password"
          autoComplete="new-password"
          className="h-11"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={describedBy('password', errors.password?.message, 'কমপক্ষে ৬ অক্ষর')}
          {...register('password')}
        />
      </FormField>
      <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
        {busy ? 'অ্যাকাউন্ট খোলা হচ্ছে…' : 'অ্যাকাউন্ট খুলুন'}
      </Button>
    </form>
  );
}
