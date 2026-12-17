import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordBodySchema } from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';

import { toApiError } from '@/lib/api-error';

import { applyApiError } from '../errors';
import { useResetPassword, useSendOtp } from '../hooks';

import { OtpField, type OtpReply } from './otp-field';

type ResetValues = z.input<typeof resetPasswordBodySchema>;

/**
 * Forgotten password: the phone, then its OTP and a new password. Ends signed in; the route
 * guards take the user home.
 */
export function ResetPasswordForm() {
  const sendOtp = useSendOtp();
  const reset = useResetPassword();
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [formError, setFormError] = useState<string | null>(null);
  const [otpReply, setOtpReply] = useState<OtpReply>(null);
  const { control, handleSubmit, setError, trigger, getValues } = useForm<
    ResetValues,
    unknown,
    z.output<typeof resetPasswordBodySchema>
  >({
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
        onError: (error) => setFormError(applyApiError(error, ['phone'], setError)),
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
        onError: (error) => setFormError(toApiError(error).message),
      },
    );
  };

  const onSubmit = handleSubmit((body) => {
    setFormError(null);
    reset.mutate(body, {
      onError: (error) =>
        setFormError(applyApiError(error, ['phone', 'otp', 'newPassword'], setError)),
    });
  });

  if (step === 'otp') {
    return (
      <>
        <FormError message={formError} />
        <OtpField
          control={control}
          name="otp"
          phone={getValues('phone')}
          reply={otpReply}
          onResend={resendOtp}
          resending={sendOtp.isPending}
        />
        <FormTextField
          control={control}
          name="newPassword"
          label="নতুন পাসওয়ার্ড"
          hint="কমপক্ষে ৬ অক্ষর"
          secure
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void onSubmit()}
        />
        <Button
          title="নতুন পাসওয়ার্ড দিয়ে ঢুকুন"
          fullWidth
          loading={reset.isPending}
          onPress={() => void onSubmit()}
        />
        <Button
          title="নম্বর বদলান"
          variant="ghost"
          fullWidth
          disabled={reset.isPending}
          onPress={() => {
            setFormError(null);
            setStep('phone');
          }}
        />
      </>
    );
  }

  return (
    <>
      <FormError message={formError} />
      <FormTextField
        control={control}
        name="phone"
        label="যে নম্বরে অ্যাকাউন্ট খুলেছেন"
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="go"
        onSubmitEditing={() => void askForOtp()}
      />
      <Button
        title="পরের ধাপ: OTP"
        fullWidth
        loading={sendOtp.isPending}
        onPress={() => void askForOtp()}
      />
    </>
  );
}
