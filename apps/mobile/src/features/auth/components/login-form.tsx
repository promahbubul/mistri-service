import { zodResolver } from '@hookform/resolvers/zod';
import { loginBodySchema } from '@/contracts';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View, type TextInputInstance } from 'react-native';
import type { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { savedLogin } from '@/lib/saved-login';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';

import { applyApiError } from '../errors';
import { useLogin } from '../hooks';

type LoginValues = z.input<typeof loginBodySchema>;

export function LoginForm() {
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const [remember, setRemember] = useState(false);
  const { control, handleSubmit, setError, reset, getValues } = useForm<
    LoginValues,
    unknown,
    z.output<typeof loginBodySchema>
  >({
    resolver: zodResolver(loginBodySchema),
    defaultValues: { phone: '', password: '' },
  });

  // A saved login fills the form and keeps the box ticked.
  useEffect(() => {
    let active = true;
    void savedLogin.load().then((saved) => {
      if (!active || !saved) return;
      reset(saved);
      setRemember(true);
    });
    return () => {
      active = false;
    };
  }, [reset]);

  const onSubmit = handleSubmit((body) => {
    setFormError(null);
    // The typed values, so the form shows them as the user wrote them next time.
    const typed = getValues();
    login.mutate(body, {
      onSuccess: () => void (remember ? savedLogin.save(typed) : savedLogin.clear()),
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
        // "username" so Google Password Manager / iCloud Keychain offer to save and fill the login.
        autoComplete="username"
        textContentType="username"
        importantForAutofill="yes"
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
        importantForAutofill="yes"
        returnKeyType="go"
        inputRef={passwordRef}
        onSubmitEditing={() => void onSubmit()}
      />
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: remember }}
          onPress={() => setRemember((value) => !value)}
          style={styles.remember}
        >
          <View style={[styles.box, remember && styles.boxChecked]}>
            {remember ? <Check size={16} color={colors.primaryForeground} strokeWidth={3} /> : null}
          </View>
          <Text>পাসওয়ার্ড সেভ রাখুন</Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/forgot-password')}
          style={styles.link}
        >
          <Text color="primary" weight="semibold">
            পাসওয়ার্ড ভুলে গেছেন?
          </Text>
        </Pressable>
      </View>
      <Button title="লগইন" fullWidth loading={login.isPending} onPress={() => void onSubmit()} />
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  remember: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH_SIZE,
  },
  link: { minHeight: MIN_TOUCH_SIZE, justifyContent: 'center' },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
});
