import { zodResolver } from '@hookform/resolvers/zod';
import { registerBodySchema } from '@mistri/shared';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { TextInputInstance } from 'react-native';
import type { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';

import { applyApiError } from '../errors';
import { useRegister } from '../hooks';

type RegisterValues = z.input<typeof registerBodySchema>;

/** Creates a customer account; applying as a worker comes later from the profile. */
export function RegisterForm() {
  const registerUser = useRegister();
  const [formError, setFormError] = useState<string | null>(null);
  const phoneRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const { control, handleSubmit, setError } = useForm<
    RegisterValues,
    unknown,
    z.output<typeof registerBodySchema>
  >({
    resolver: zodResolver(registerBodySchema),
    defaultValues: { name: '', phone: '', password: '' },
  });

  const onSubmit = handleSubmit((body) => {
    setFormError(null);
    registerUser.mutate(body, {
      onError: (error) =>
        setFormError(applyApiError(error, ['name', 'phone', 'password'], setError)),
    });
  });

  return (
    <>
      <FormError message={formError} />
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
        onSubmitEditing={() => void onSubmit()}
      />
      <Button
        title="অ্যাকাউন্ট খুলুন"
        fullWidth
        loading={registerUser.isPending}
        onPress={() => void onSubmit()}
      />
    </>
  );
}
