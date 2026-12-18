'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  formatTaka,
  SMS_PROVIDER_LABELS,
  SMS_PROVIDERS,
  type SmsCheckResult,
  type SmsSettings,
} from '@/contracts';
import { CheckCircle2, Eye, EyeOff, XCircle } from 'lucide-react';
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

import { useCheckSmsKey, useRevealSmsKey, useSmsSettings, useUpdateSmsSettings } from '../hooks';
import {
  smsSettingsFormSchema,
  toSmsForm,
  type SmsSettingsFormOutput,
  type SmsSettingsFormValues,
} from '../schemas';

const FIELDS = ['provider', 'senderId', 'apiKey'] as const;
const SENDER_HINT = 'BulkSMSBD → Sender ID থেকে অনুমোদিত নম্বরটা।';
const KEY_PATTERN = /^[A-Za-z0-9]{10,100}$/;

/** Which gateway sends the OTPs, with its key; the admin can look at and check the key. */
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
  const reveal = useRevealSmsKey();
  const check = useCheckSmsKey();
  const [formError, setFormError] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [checked, setChecked] = useState<SmsCheckResult | null>(null);
  const form = useForm<SmsSettingsFormValues, unknown, SmsSettingsFormOutput>({
    resolver: zodResolver(smsSettingsFormSchema),
    defaultValues: toSmsForm(saved),
    values: toSmsForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const errors = form.formState.errors;
  const off = useWatch({ control: form.control, name: 'provider' }) === 'NONE';
  const typedKey = useWatch({ control: form.control, name: 'apiKey' }).trim();
  const keyHint = saved.apiKeySet
    ? `সংরক্ষিত key-এর শেষ ৪টি অক্ষর: ${saved.apiKeyHint ?? '—'}। চোখের বোতাম চাপলে পুরো key দেখা যাবে। বদলাতে চাইলে নতুন key দিন।`
    : 'BulkSMSBD → Developers থেকে API key।';

  const toggleKey = () => {
    if (visible) return setVisible(false);
    // An empty field with a stored key: fetch it (audited), so the admin sees the key in use.
    if (!typedKey && saved.apiKeySet) {
      reveal.mutate(undefined, {
        onSuccess: (apiKey) => {
          if (apiKey) form.setValue('apiKey', apiKey, { shouldDirty: true });
          setVisible(true);
        },
        onError: (problem) => toast.error(toApiError(problem).message),
      });
      return;
    }
    setVisible(true);
  };

  const runCheck = () => {
    setChecked(null);
    if (typedKey && !KEY_PATTERN.test(typedKey)) {
      form.setError('apiKey', { message: 'সঠিক API key দিন' });
      return;
    }
    check.mutate(typedKey || undefined, {
      onSuccess: setChecked,
      onError: (problem) => toast.error(toApiError(problem).message),
    });
  };

  const submit = form.handleSubmit((body) => {
    setFormError(null);
    update.mutate(body, {
      onSuccess: (settings) => {
        form.reset(toSmsForm(settings), { keepDirtyValues: false });
        setVisible(false);
        toast.success('SMS-এর সেটিং সংরক্ষণ হয়েছে');
      },
      onError: (problem) => setFormError(applyApiError(problem, FIELDS, form.setError)),
    });
  });

  const keyField = form.register('apiKey', { onChange: () => setChecked(null) });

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
            <div className="relative">
              <Input
                id="sms-key"
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                spellCheck={false}
                className="h-11 pr-11 font-mono"
                disabled={!saved.canStoreKey}
                aria-invalid={Boolean(errors.apiKey)}
                aria-describedby={describedBy('sms-key', errors.apiKey?.message, keyHint)}
                {...keyField}
              />
              <button
                type="button"
                onClick={toggleKey}
                disabled={reveal.isPending}
                aria-label={visible ? 'API key লুকান' : 'API key দেখান'}
                aria-pressed={visible}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
              >
                {visible ? (
                  <EyeOff className="size-4" aria-hidden />
                ) : (
                  <Eye className="size-4" aria-hidden />
                )}
              </button>
            </div>
          </FormField>
          {!saved.canStoreKey ? (
            <p className="text-sm text-destructive">
              সার্ভারে এনক্রিপশন কী নেই, তাই নতুন API key সংরক্ষণ করা যাবে না।
            </p>
          ) : null}
          <div className="flex flex-col gap-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full sm:w-fit"
                disabled={check.isPending || (!typedKey && !saved.apiKeySet)}
                onClick={runCheck}
              >
                {check.isPending ? 'যাচাই হচ্ছে…' : 'API key যাচাই করুন'}
              </Button>
              <CheckResult result={checked} />
            </div>
            <p className="text-xs text-muted-foreground">
              লেখা key (খালি থাকলে সংরক্ষিত key) দিয়ে BulkSMSBD-র ব্যালেন্স পড়ে দেখা হয়, কোনো SMS যায়
              না। Sender ID ঠিক আছে কি না দেখতে সংরক্ষণের পর «টেস্ট SMS» ট্যাব থেকে একটা SMS পাঠান।
            </p>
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

function CheckResult({ result }: { result: SmsCheckResult | null }) {
  if (!result) return null;
  if (result.ok) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-sm text-primary">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden />
        key ঠিক আছে
        {result.balance !== null ? `, ব্যালেন্স ${formatTaka(result.balance)}` : ''}
      </p>
    );
  }
  return (
    <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
      <XCircle className="size-4 shrink-0" aria-hidden />
      {result.providerCode === null
        ? 'BulkSMSBD উত্তর দেয়নি, একটু পরে আবার চেষ্টা করুন'
        : `BulkSMSBD key নেয়নি (কোড ${result.providerCode})। key আর IP Whitelist দেখুন।`}
    </p>
  );
}
