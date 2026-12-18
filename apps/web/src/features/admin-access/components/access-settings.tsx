'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type AccessSettings } from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { applyApiError } from '@/features/auth/errors';
import { toApiError } from '@/lib/api-error';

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
    id: 'maxAccountsPerDevice',
    label: 'এক ডিভাইসে সর্বোচ্চ অ্যাকাউন্ট',
    hint: 'এর বেশি হলে ডিভাইসটা ব্লক হয়, আপনি তুলে না দেওয়া পর্যন্ত।',
  },
  {
    id: 'maxOtpPerDevicePerDay',
    label: 'এক ডিভাইস থেকে দিনে সাইন-আপ OTP',
    hint: 'এর বেশি চাইলে ডিভাইসটা ২৪ ঘণ্টা ব্লক থাকে।',
  },
  {
    id: 'maxOtpPerIpPerDay',
    label: 'এক IP থেকে দিনে সাইন-আপ OTP',
    hint: 'মোবাইল নেটওয়ার্কে অনেকে একই IP-তে থাকেন, তাই বেশি রাখুন। এর বেশি হলে ২৪ ঘণ্টা ব্লক।',
  },
] as const;

/** The support number shown at a limit, and the sign-up limits. */
export function AccessSettingsCard() {
  const settings = useAccessSettings();
  if (settings.data) return <SettingsForm saved={settings.data} />;
  if (settings.isError) {
    return (
      <ErrorState
        message={toApiError(settings.error).message}
        onRetry={() => void settings.refetch()}
        retrying={settings.isRefetching}
      />
    );
  }
  return (
    <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
      <span className="sr-only">সুরক্ষার সেটিং আনা হচ্ছে…</span>
    </div>
  );
}

function SettingsForm({ saved }: { saved: AccessSettings }) {
  const update = useUpdateAccessSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<AccessSettingsFormValues, unknown, AccessSettings>({
    resolver: zodResolver(accessSettingsFormSchema),
    defaultValues: toAccessForm(saved),
    values: toAccessForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit((next) => {
    setFormError(null);
    update.mutate(next, {
      onSuccess: (settings) => {
        form.reset(toAccessForm(settings), { keepDirtyValues: false });
        toast.success('সুরক্ষার সেটিং সংরক্ষণ হয়েছে');
      },
      onError: (problem) => setFormError(applyApiError(problem, FIELDS, form.setError)),
    });
  });

  const phoneHint = 'OTP বা রিসেটের সীমা শেষ হলে ইউজার এই নম্বরে কল করতে বলা হবে।';
  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">সাপোর্ট নম্বর আর সাইন-আপের সীমা</h2>
            <p className="text-sm text-muted-foreground">
              একই নম্বরে দিনে ৩টার বেশি OTP যায় না, আর মাসে ৩ বারের বেশি পাসওয়ার্ড রিসেট করা যায় না।
              নিচের সীমা ভুয়া অ্যাকাউন্ট আর SMS খরচ ঠেকায়। লগইন কখনো বন্ধ হয় না।
            </p>
          </div>
          <FormField
            id="supportPhone"
            label="সাপোর্ট নম্বর"
            error={errors.supportPhone?.message}
            hint={phoneHint}
          >
            <Input
              id="supportPhone"
              type="tel"
              inputMode="tel"
              placeholder="01XXXXXXXXX"
              className="h-11 sm:max-w-72"
              aria-invalid={Boolean(errors.supportPhone)}
              aria-describedby={describedBy(
                'supportPhone',
                errors.supportPhone?.message,
                phoneHint,
              )}
              {...form.register('supportPhone')}
            />
          </FormField>
          <div className="grid gap-4 md:grid-cols-3">
            {LIMITS.map(({ id, label, hint }) => (
              <FormField key={id} id={id} label={label} error={errors[id]?.message} hint={hint}>
                <Input
                  id={id}
                  inputMode="numeric"
                  autoComplete="off"
                  className="h-11"
                  aria-invalid={Boolean(errors[id])}
                  aria-describedby={describedBy(id, errors[id]?.message, hint)}
                  {...form.register(id)}
                />
              </FormField>
            ))}
          </div>
          <FormError message={formError} />
          <Button
            type="submit"
            size="lg"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={update.isPending}
          >
            {update.isPending ? 'জমা হচ্ছে…' : 'সংরক্ষণ করুন'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
