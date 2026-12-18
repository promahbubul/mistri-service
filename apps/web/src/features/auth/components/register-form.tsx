'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { registerBodySchema, type SendOtpResponse } from '@/contracts';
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
import { useRegister, useSendOtp } from '../hooks';

import { OtpField } from './otp-field';
import { SupportContact } from './support-contact';

type RegisterForm = z.input<typeof registerBodySchema>;
const DETAILS = ['name', 'phone', 'password'] as const;

/**
 * Creates a customer account in two steps: name, phone and password, then the OTP for that phone.
 * Becoming a worker is offered on /welcome next.
 */
export function RegisterForm() {
  const router = useRouter();
  // Stays true until the next page has rendered, so the button cannot be pressed twice.
  const [navigating, startNavigation] = useTransition();
  const registerUser = useRegister();
  const sendOtp = useSendOtp();
  const [step, setStep] = useState<'details' | 'otp'>('details');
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
  } = useForm<RegisterForm, unknown, z.output<typeof registerBodySchema>>({
    resolver: zodResolver(registerBodySchema),
    defaultValues: { name: '', phone: '', password: '', otp: '' },
  });

  const askForOtp = async () => {
    setFormError(null);
    if (!(await trigger(DETAILS))) return;
    const phone = registerBodySchema.shape.phone.parse(getValues('phone'));
    sendOtp.mutate(
      { phone, purpose: 'REGISTER' },
      {
        onSuccess: (data) => {
          setOtpReply({ ...data, at: Date.now() });
          setStep('otp');
        },
        onError: (error) => {
          setSupport(needsSupport(error));
          setFormError(applyApiError(error, DETAILS, setError));
        },
      },
    );
  };

  /** A new code for the same phone (decision 0009). */
  const resendOtp = () => {
    setFormError(null);
    const phone = registerBodySchema.shape.phone.parse(getValues('phone'));
    sendOtp.mutate(
      { phone, purpose: 'REGISTER' },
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
    registerUser.mutate(body, {
      onSuccess: () => startNavigation(() => router.replace('/welcome')),
      onError: (error) => {
        setSupport(needsSupport(error));
        setFormError(applyApiError(error, [...DETAILS, 'otp'], setError));
      },
    });
  });

  const busy = registerUser.isPending || sendOtp.isPending || navigating;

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
          onCode={(code) => {
            setValue('otp', code);
            void onSubmit();
          }}
        />
        <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
          {busy ? 'অ্যাকাউন্ট খোলা হচ্ছে…' : 'অ্যাকাউন্ট খুলুন'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11"
          disabled={busy}
          onClick={() => {
            setFormError(null);
            setStep('details');
          }}
        >
          নম্বর বা তথ্য বদলান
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
        {sendOtp.isPending ? 'যাচাই হচ্ছে…' : 'পরের ধাপ: OTP'}
      </Button>
    </form>
  );
}
