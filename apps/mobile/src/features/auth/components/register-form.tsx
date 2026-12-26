import { zodResolver } from '@hookform/resolvers/zod';
import { registerBodySchema } from '@/contracts';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { TextInputInstance } from 'react-native';
import type { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

import { applyApiError, authErrorMessage, needsSupport } from '../errors';
import { useRegister, useSendOtp } from '../hooks';

import { OtpField, type OtpReply } from './otp-field';
import { SupportCallButton } from './support-call';

type RegisterValues = z.input<typeof registerBodySchema>;
const DETAILS = ['name', 'phone', 'password'] as const;

/**
 * Creates a customer account in two steps: name, phone and password, then the OTP for that phone.
 * Applying as a worker comes later from the profile.
 */
export function RegisterForm() {
  const registerUser = useRegister();
  const sendOtp = useSendOtp();
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [formError, setFormError] = useState<string | null>(null);
  // A limit only support can lift: show the support number.
  const [support, setSupport] = useState(false);
  const [otpReply, setOtpReply] = useState<OtpReply>(null);
  const phoneRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const { control, handleSubmit, setError, trigger, getValues } = useForm<
    RegisterValues,
    unknown,
    z.output<typeof registerBodySchema>
  >({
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
    registerUser.mutate(body, {
      onError: (error) => {
        setSupport(needsSupport(error));
        setFormError(applyApiError(error, [...DETAILS, 'otp'], setError));
      },
    });
  });

  if (step === 'otp') {
    return (
      <>
        <Text variant="title">OTP দিন</Text>
        <FormError message={formError} />
        {support ? <SupportCallButton /> : null}
        <OtpField
          control={control}
          name="otp"
          phone={getValues('phone')}
          reply={otpReply}
          onResend={resendOtp}
          resending={sendOtp.isPending}
          onSubmit={() => void onSubmit()}
        />
        <Button
          title="অ্যাকাউন্ট খুলুন"
          fullWidth
          loading={registerUser.isPending}
          onPress={() => void onSubmit()}
        />
        <Button
          title="নম্বর বদলান"
          variant="ghost"
          fullWidth
          disabled={registerUser.isPending}
          onPress={() => {
            setFormError(null);
            setStep('details');
          }}
        />
      </>
    );
  }

  return (
    <>
      <Text variant="title">নতুন অ্যাকাউন্ট</Text>
      <FormError message={formError} />
      {support ? <SupportCallButton /> : null}
      <FormTextField
        control={control}
        name="name"
        label="আপনার নাম"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => phoneRef.current?.focus()}
      />
      <FormTextField
        control={control}
        name="phone"
        label="মোবাইল নম্বর"
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="next"
        inputRef={phoneRef}
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <FormTextField
        control={control}
        name="password"
        label="পাসওয়ার্ড"
        hint="কমপক্ষে ৬ অক্ষর"
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        inputRef={passwordRef}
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
