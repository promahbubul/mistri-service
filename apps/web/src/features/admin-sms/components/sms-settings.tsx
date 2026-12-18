'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { SMS_PROVIDER_LABELS, SMS_PROVIDERS, type SmsSettings } from '@/contracts';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { applyApiError } from '@/features/auth/errors';
import { toApiError } from '@/lib/api-error';

import { useSmsSettings, useUpdateSmsSettings } from '../hooks';
import {
  smsSettingsFormSchema,
  toSmsForm,
  type SmsSettingsFormOutput,
  type SmsSettingsFormValues,
} from '../schemas';

const FIELDS = ['provider', 'senderId', 'apiKey', 'costPerSms', 'lowBalance'] as const;
const SENDER_HINT = 'BulkSMSBD → Sender ID থেকে অনুমোদিত নম্বরটা।';
const COST_HINT = 'শুধু হিসাবের জন্য। BulkSMSBD-র Non Masking রেট।';
const LOW_HINT = 'ব্যালেন্স এর নিচে নামলে লাল সতর্কবার্তা দেখাবে।';

/** Which gateway sends the OTPs, with its key; the key is never shown again. */
export function SmsSettingsCard() {
  const settings = useSmsSettings();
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
    <div aria-busy className="h-96 animate-pulse rounded-xl bg-muted">
      <span className="sr-only">SMS-এর সেটিং আনা হচ্ছে…</span>
    </div>
  );
}

function SettingsForm({ saved }: { saved: SmsSettings }) {
  const update = useUpdateSmsSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SmsSettingsFormValues, unknown, SmsSettingsFormOutput>({
    resolver: zodResolver(smsSettingsFormSchema),
    defaultValues: toSmsForm(saved),
    values: toSmsForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const errors = form.formState.errors;
  const off = useWatch({ control: form.control, name: 'provider' }) === 'NONE';
  const keyHint = saved.apiKeySet
    ? `সংরক্ষিত key-এর শেষ ৪টি অক্ষর: ${saved.apiKeyHint ?? '—'}। বদলাতে চাইলে নতুন key দিন, না হলে খালি রাখুন।`
    : 'BulkSMSBD → Developers থেকে API key।';

  const submit = form.handleSubmit((body) => {
    setFormError(null);
    update.mutate(body, {
      onSuccess: (settings) => {
        form.reset(toSmsForm(settings), { keepDirtyValues: false });
        toast.success('SMS-এর সেটিং সংরক্ষণ হয়েছে');
      },
      onError: (problem) => setFormError(applyApiError(problem, FIELDS, form.setError)),
    });
  });

  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">সেটিং</h2>
            {saved.source === 'ENV' ? (
              <p className="text-sm text-muted-foreground">
                এখন সার্ভারের env-এর সেটিং চলছে। এখানে সংরক্ষণ করলে এগুলোই চলবে।
              </p>
            ) : null}
          </div>
          <FormField id="sms-provider" label="SMS সার্ভিস" error={errors.provider?.message}>
            <Select id="sms-provider" className="h-11 sm:max-w-72" {...form.register('provider')}>
              {SMS_PROVIDERS.map((provider) => (
                <option key={provider} value={provider}>
                  {SMS_PROVIDER_LABELS[provider]}
                </option>
              ))}
            </Select>
          </FormField>
          {off ? (
            <p role="alert" className="text-sm text-destructive">
              বন্ধ থাকলে কোনো SMS যায় না, আর সবার জন্য ডিফল্ট OTP চলে। লাইভে বন্ধ রাখবেন না।
            </p>
          ) : null}
          <FormField
            id="sms-sender"
            label="Sender ID"
            error={errors.senderId?.message}
            hint={SENDER_HINT}
          >
            <Input
              id="sms-sender"
              autoComplete="off"
              className="h-11 sm:max-w-72"
              aria-invalid={Boolean(errors.senderId)}
              aria-describedby={describedBy('sms-sender', errors.senderId?.message, SENDER_HINT)}
              {...form.register('senderId')}
            />
          </FormField>
          <FormField id="sms-key" label="API key" error={errors.apiKey?.message} hint={keyHint}>
            <Input
              id="sms-key"
              type="password"
              autoComplete="new-password"
              className="h-11"
              disabled={!saved.canStoreKey}
              aria-invalid={Boolean(errors.apiKey)}
              aria-describedby={describedBy('sms-key', errors.apiKey?.message, keyHint)}
              {...form.register('apiKey')}
            />
          </FormField>
          {!saved.canStoreKey ? (
            <p className="text-sm text-destructive">
              সার্ভারে এনক্রিপশন কী নেই, তাই নতুন API key সংরক্ষণ করা যাবে না।
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="sms-cost"
              label="প্রতি SMS-এর খরচ (টাকা)"
              error={errors.costPerSms?.message}
              hint={COST_HINT}
            >
              <Input
                id="sms-cost"
                inputMode="decimal"
                autoComplete="off"
                className="h-11"
                aria-invalid={Boolean(errors.costPerSms)}
                aria-describedby={describedBy('sms-cost', errors.costPerSms?.message, COST_HINT)}
                {...form.register('costPerSms')}
              />
            </FormField>
            <FormField
              id="sms-low"
              label="কম ব্যালেন্সের সীমা (টাকা)"
              error={errors.lowBalance?.message}
              hint={LOW_HINT}
            >
              <Input
                id="sms-low"
                inputMode="decimal"
                autoComplete="off"
                className="h-11"
                aria-invalid={Boolean(errors.lowBalance)}
                aria-describedby={describedBy('sms-low', errors.lowBalance?.message, LOW_HINT)}
                {...form.register('lowBalance')}
              />
            </FormField>
          </div>
          <FormError message={formError} />
          <Button
            type="submit"
            size="lg"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={update.isPending}
          >
            {update.isPending ? 'জমা হচ্ছে…' : 'সেটিং সংরক্ষণ করুন'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
