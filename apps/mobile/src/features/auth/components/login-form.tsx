import { zodResolver } from '@hookform/resolvers/zod';
import { loginBodySchema } from '@mistri/shared';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { TextInputInstance } from 'react-native';
import type { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';

import { applyApiError } from '../errors';
import { useLogin } from '../hooks';

type LoginValues = z.input<typeof loginBodySchema>;

export function LoginForm() {
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const { control, handleSubmit, setError } = useForm<
    LoginValues,
    unknown,
    z.output<typeof loginBodySchema>
  >({
    resolver: zodResolver(loginBodySchema),
    defaultValues: { phone: '', password: '' },
  });

  const onSubmit = handleSubmit((body) => {
    setFormError(null);
    login.mutate(body, {
      onError: (error) => setFormError(applyApiError(error, ['phone', 'password'], setError)),
    });
  });

  return (
    <>
      <FormError message={formError} />
      <FormTextField
        control={control}
        name="phone"
        label="মোবাইল নম্বর"
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <FormTextField
        control={control}
        name="password"
        label="পাসওয়ার্ড"
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        inputRef={passwordRef}
        onSubmitEditing={() => void onSubmit()}
      />
      <Button title="লগইন" fullWidth loading={login.isPending} onPress={() => void onSubmit()} />
    </>
  );
}
