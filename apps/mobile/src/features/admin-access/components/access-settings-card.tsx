import { zodResolver } from '@hookform/resolvers/zod';
import type { AccessSettings } from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { LoadedCard } from '@/components/loaded-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';

import { useAccessSettings, useUpdateAccessSettings } from '../hooks';
import { accessSettingsFormSchema, toAccessForm, type AccessSettingsFormValues } from '../schemas';

const FIELDS = [
  'supportPhone',
  'maxAccountsPerDevice',
  'maxOtpPerDevicePerDay',
  'maxOtpPerIpPerDay',
] as const;

const LIMITS = [
  {
    name: 'maxAccountsPerDevice',
    label: 'এক ডিভাইসে সর্বোচ্চ অ্যাকাউন্ট',
    hint: 'এর বেশি হলে ডিভাইসটা ব্লক হয়, ওয়েব থেকে তুলে না দেওয়া পর্যন্ত।',
  },
  {
    name: 'maxOtpPerDevicePerDay',
    label: 'এক ডিভাইস থেকে দিনে সাইন-আপ OTP',
    hint: 'এর বেশি চাইলে ডিভাইসটা ২৪ ঘণ্টা ব্লক থাকে।',
  },
  {
    name: 'maxOtpPerIpPerDay',
    label: 'এক IP থেকে দিনে সাইন-আপ OTP',
    hint: 'মোবাইল নেটওয়ার্কে অনেকে একই IP-তে থাকেন, তাই বেশি রাখুন।',
  },
] as const;

/** The support number shown at a limit, and the sign-up limits. */
export function AccessSettingsCard() {
  const settings = useAccessSettings();
  return <LoadedCard query={settings}>{(saved) => <SettingsForm saved={saved} />}</LoadedCard>;
}

function SettingsForm({ saved }: { saved: AccessSettings }) {
  const update = useUpdateAccessSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const form = useForm<AccessSettingsFormValues, unknown, AccessSettings>({
    resolver: zodResolver(accessSettingsFormSchema),
    defaultValues: toAccessForm(saved),
    values: toAccessForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const submit = form.handleSubmit((next) => {
    setFormError(null);
    setDone(false);
    update.mutate(next, {
      onSuccess: (settings) => {
        form.reset(toAccessForm(settings), { keepDirtyValues: false });
        setDone(true);
      },
      onError: (error) => setFormError(applyApiError(error, FIELDS, form.setError)),
    });
  });

  return (
    <Card>
      <Text variant="heading">সাপোর্ট নম্বর আর সাইন-আপের সীমা</Text>
      <Text variant="caption" color="textMuted">
        সীমাগুলো ভুয়া অ্যাকাউন্ট আর SMS খরচ ঠেকায়। লগইন কখনো বন্ধ হয় না।
      </Text>
      <FormTextField
        control={form.control}
        name="supportPhone"
        label="সাপোর্ট নম্বর"
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        maxLength={20}
        hint="OTP বা রিসেটের সীমা শেষ হলে ইউজারকে এই নম্বরে কল করতে বলা হবে।"
      />
      {LIMITS.map((limit) => (
        <FormTextField
          key={limit.name}
          control={form.control}
          keyboardType="number-pad"
          maxLength={4}
          {...limit}
        />
      ))}
      <FormError message={formError} />
      {done ? (
        <Text color="primary" accessibilityLiveRegion="polite">
          সংরক্ষণ হয়েছে।
        </Text>
      ) : null}
      <Button
        title="সংরক্ষণ করুন"
        fullWidth
        loading={update.isPending}
        onPress={() => void submit()}
      />
    </Card>
  );
}
