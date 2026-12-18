'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordBodySchema, type SendOtpResponse } from '@/contracts';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { describedBy, FormField } from '@/components/form/form-field';
import { FormError } from '@/components/form/form-error';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toAsciiDigits } from '@/features/commissions/schemas';

import { applyApiError, authErrorMessage, needsSupport } from '../errors';
import { useResetPassword, useSendOtp } from '../hooks';
import { pathAfterSignIn } from '../navigation';

import { OtpField } from './otp-field';
import { SupportContact } from './support-contact';

type ResetForm = z.input<typeof resetPasswordBodySchema>;
const FIELDS = ['phone', 'otp', 'newPassword'] as const;

/** Forgotten password: the phone, then its OTP and a new password. Signs in at the end. */
export function ResetPasswordForm() {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const sendOtp = useSendOtp();
  const reset = useResetPassword();
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [formError, setFormError] = useState<string | null>(null);
  // A limit only support can lift: show the support number.
  const [support, setSupport] = useState(false);
  const [otpReply, setOtpReply] = useState<(SendOtpResponse & { at: number }) | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    trigger,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<ResetForm, unknown, z.output<typeof resetPasswordBodySchema>>({
    resolver: zodResolver(resetPasswordBodySchema),
    defaultValues: { phone: '', otp: '', newPassword: '' },
  });

  const askForOtp = async () => {
    setFormError(null);
    if (!(await trigger('phone'))) return;
    const phone = resetPasswordBodySchema.shape.phone.parse(getValues('phone'));
    sendOtp.mutate(
      { phone, purpose: 'RESET_PASSWORD' },
      {
        onSuccess: (data) => {
          setOtpReply({ ...data, at: Date.now() });
          setStep('otp');
        },
        onError: (error) => {
          setSupport(needsSupport(error));
          setFormError(applyApiError(error, ['phone'], setError));
        },
      },
    );
  };

  /** A new code for the same phone (decision 0009). */
  const resendOtp = () => {
    setFormError(null);
    const phone = resetPasswordBodySchema.shape.phone.parse(getValues('phone'));
    sendOtp.mutate(
      { phone, purpose: 'RESET_PASSWORD' },
      {
        onSuccess: (data) => setOtpReply({ ...data, at: Date.now() }),
        onError: (error) => {
          setSupport(needsSupport(error));
          setFormError(authErrorMessage(error));
        },
      },
    );
  };

  const onSubmit = handleSubmit((body) => {
    setFormError(null);
    setSupport(false);
    reset.mutate(body, {
      onSuccess: ({ user }) =>
        startNavigation(() => {
          router.replace(pathAfterSignIn(user));
          router.refresh();
        }),
      onError: (error) => {
        setSupport(needsSupport(error));
        setFormError(applyApiError(error, FIELDS, setError));
      },
    });
  });

  const busy = sendOtp.isPending || reset.isPending || navigating;

  if (step === 'otp') {
    return (
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />
        {support ? <SupportContact /> : null}
        <OtpField
          phone={getValues('phone')}
          error={errors.otp?.message}
          field={register('otp', { setValueAs: (value: string) => toAsciiDigits(value) })}
          reply={otpReply}
          onResend={resendOtp}
          resending={sendOtp.isPending}
          onCode={(code) => setValue('otp', code)}
        />
        <FormField
          id="newPassword"
          label="নতুন পাসওয়ার্ড"
          error={errors.newPassword?.message}
          hint="কমপক্ষে ৬ অক্ষর"
        >
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            className="h-11"
            aria-invalid={Boolean(errors.newPassword)}
            aria-describedby={describedBy(
              'newPassword',
              errors.newPassword?.message,
              'কমপক্ষে ৬ অক্ষর',
            )}
            {...register('newPassword')}
          />
        </FormField>
        <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
          {busy ? 'জমা হচ্ছে…' : 'নতুন পাসওয়ার্ড দিয়ে ঢুকুন'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11"
          disabled={busy}
          onClick={() => {
            setFormError(null);
            setStep('phone');
          }}
        >
          নম্বর বদলান
        </Button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void askForOtp();
      }}
      noValidate
      className="flex flex-col gap-4"
    >
      <FormError message={formError} />
      {support ? <SupportContact /> : null}
      <FormField id="phone" label="যে নম্বরে অ্যাকাউন্ট খুলেছেন" error={errors.phone?.message}>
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
      <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
        {busy ? 'যাচাই হচ্ছে…' : 'পরের ধাপ: OTP'}
      </Button>
    </form>
  );
}
