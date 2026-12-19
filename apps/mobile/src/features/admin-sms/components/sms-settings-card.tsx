import { zodResolver } from '@hookform/resolvers/zod';
import {
  SMS_PROVIDERS,
  SMS_PROVIDER_LABELS,
  checkSmsSettingsBodySchema,
  formatTaka,
  type SmsCheckResult,
  type SmsSettings,
  type UpdateSmsSettingsBody,
} from '@/contracts';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { LoadedCard } from '@/components/loaded-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import { useCheckSmsKey, useRevealSmsKey, useSmsSettings, useUpdateSmsSettings } from '../hooks';
import { smsSettingsFormSchema, toSmsForm, type SmsSettingsFormValues } from '../schemas';

const FIELDS = ['provider', 'senderId', 'apiKey'] as const;

/** Which gateway sends the OTPs, with its key; the admin can look at and check the key. */
export function SmsSettingsCard() {
  const settings = useSmsSettings();
  return <LoadedCard query={settings}>{(saved) => <SettingsForm saved={saved} />}</LoadedCard>;
}

function checkText(result: SmsCheckResult): string {
  if (result.ok) {
    const balance = result.balance === null ? '' : `, ব্যালেন্স ${formatTaka(result.balance)}`;
    return `key ঠিক আছে${balance}`;
  }
  return result.providerCode === null
    ? 'BulkSMSBD উত্তর দেয়নি, একটু পরে আবার চেষ্টা করুন'
    : `BulkSMSBD key নেয়নি (কোড ${result.providerCode})। key আর IP Whitelist দেখুন।`;
}

function SettingsForm({ saved }: { saved: SmsSettings }) {
  const update = useUpdateSmsSettings();
  const reveal = useRevealSmsKey();
  const check = useCheckSmsKey();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [shownKey, setShownKey] = useState<string | null>(null);
  const form = useForm<SmsSettingsFormValues, unknown, UpdateSmsSettingsBody>({
    resolver: zodResolver(smsSettingsFormSchema),
    defaultValues: toSmsForm(saved),
    values: toSmsForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const off = useWatch({ control: form.control, name: 'provider' }) === 'NONE';
  const typedKey = useWatch({ control: form.control, name: 'apiKey' }).trim();

  const toggleKey = () => {
    if (shownKey) setShownKey(null);
    else reveal.mutate(undefined, { onSuccess: setShownKey });
  };
  const runCheck = () => {
    const parsed = checkSmsSettingsBodySchema.safeParse({ apiKey: typedKey || undefined });
    if (!parsed.success) {
      form.setError('apiKey', { message: parsed.error.issues[0]?.message });
      return;
    }
    check.mutate(parsed.data.apiKey);
  };
  const submit = form.handleSubmit((body) => {
    setFormError(null);
    setDone(false);
    update.mutate(body, {
      onSuccess: (settings) => {
        form.reset(toSmsForm(settings), { keepDirtyValues: false });
        setShownKey(null);
        check.reset();
        setDone(true);
      },
      onError: (error) => setFormError(applyApiError(error, FIELDS, form.setError)),
    });
  });
  const sideError = reveal.error ?? check.error;

  return (
    <Card>
      <Text variant="heading">সেটিং</Text>
      {saved.source === 'ENV' ? (
        <Text variant="caption" color="textMuted">
          এখন সার্ভারের env-এর সেটিং চলছে। এখানে সংরক্ষণ করলে এগুলোই চলবে।
        </Text>
      ) : null}
      <Text variant="label">SMS সার্ভিস</Text>
      <Controller
        control={form.control}
        name="provider"
        render={({ field }) => (
          <View style={styles.wrap}>
            {SMS_PROVIDERS.map((provider) => (
              <Chip
                key={provider}
                label={SMS_PROVIDER_LABELS[provider]}
                selected={field.value === provider}
                onPress={() => field.onChange(provider)}
              />
            ))}
          </View>
        )}
      />
      {off ? (
        <Text variant="caption" color="danger">
          বন্ধ থাকলে কোনো SMS যায় না, আর সবার জন্য ডিফল্ট OTP চলে। লাইভে বন্ধ রাখবেন না।
        </Text>
      ) : null}
      <FormTextField
        control={form.control}
        name="senderId"
        label="Sender ID"
        hint="BulkSMSBD → Sender ID থেকে অনুমোদিত নম্বরটা।"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={20}
      />
      {saved.canStoreKey ? (
        <FormTextField
          control={form.control}
          name="apiKey"
          label={saved.apiKeySet ? 'নতুন API key' : 'API key'}
          hint={
            saved.apiKeySet
              ? `এখনকার key-এর শেষ ৪টি অক্ষর: ${saved.apiKeyHint ?? '—'}। না বদলালে খালি রাখুন।`
              : 'BulkSMSBD → Developers থেকে API key।'
          }
          secure
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          maxLength={100}
        />
      ) : (
        <Text variant="caption" color="danger">
          সার্ভারে এনক্রিপশন কী নেই, তাই নতুন API key সংরক্ষণ করা যাবে না।
        </Text>
      )}
      {shownKey ? (
        <View style={styles.key}>
          <Text variant="caption" color="textMuted">
            এখনকার API key
          </Text>
          <Text weight="semibold" selectable>
            {shownKey}
          </Text>
        </View>
      ) : null}
      <View style={styles.wrap}>
        {saved.apiKeySet ? (
          <Button
            title={shownKey ? 'key লুকান' : 'key দেখুন'}
            variant="outline"
            loading={reveal.isPending}
            onPress={toggleKey}
          />
        ) : null}
        <Button
          title="key যাচাই করুন"
          variant="outline"
          loading={check.isPending}
          disabled={!typedKey && !saved.apiKeySet}
          onPress={runCheck}
        />
      </View>
      {check.data ? (
        <Text color={check.data.ok ? 'primary' : 'danger'} accessibilityLiveRegion="polite">
          {checkText(check.data)}
        </Text>
      ) : null}
      <FormError message={formError ?? (sideError ? toApiError(sideError).message : null)} />
      {done ? (
        <Text color="primary" accessibilityLiveRegion="polite">
          সংরক্ষণ হয়েছে।
        </Text>
      ) : null}
      <Button
        title="সেটিং সংরক্ষণ করুন"
        fullWidth
        loading={update.isPending}
        onPress={() => void submit()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  key: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.muted,
  },
});
