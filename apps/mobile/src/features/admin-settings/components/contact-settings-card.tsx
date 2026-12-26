import { zodResolver } from '@hookform/resolvers/zod';
import type { ContactSettings } from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { LoadedCard } from '@/components/loaded-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';

import { useContactSettings, useUpdateContactSettings } from '../hooks';
import {
  contactSettingsFormSchema,
  toContactForm,
  type ContactSettingsFormValues,
} from '../schemas';

const FIELDS = ['phone', 'whatsapp', 'email', 'address', 'hours'] as const;

/** Phone, WhatsApp, email, address and hours shown on the contact page and in the apps. */
export function ContactSettingsCard() {
  const settings = useContactSettings();
  return <LoadedCard query={settings}>{(saved) => <SettingsForm saved={saved} />}</LoadedCard>;
}

function SettingsForm({ saved }: { saved: ContactSettings }) {
  const update = useUpdateContactSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const form = useForm<ContactSettingsFormValues, unknown, ContactSettings>({
    resolver: zodResolver(contactSettingsFormSchema),
    defaultValues: toContactForm(saved),
    // A refetch brings another admin's change in, without losing what is being typed.
    values: toContactForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const submit = form.handleSubmit((next) => {
    setFormError(null);
    setDone(false);
    update.mutate(next, {
      onSuccess: (settings) => {
        form.reset(toContactForm(settings), { keepDirtyValues: false });
        setDone(true);
      },
      onError: (error) => setFormError(applyApiError(error, FIELDS, form.setError)),
    });
  });

  return (
    <Card>
      <Text variant="heading">যোগাযোগের তথ্য</Text>
      <Text variant="caption" color="textMuted">
        ওয়েবসাইটের যোগাযোগ পাতা আর অ্যাপে এগুলো দেখাবে। যে ঘর খালি, সেটা দেখাবে না।
      </Text>
      <FormTextField
        control={form.control}
        name="phone"
        label="সাপোর্ট নম্বর"
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        maxLength={20}
        hint="খালি রাখলে সুরক্ষার সেটিংয়ের নম্বর দেখাবে।"
      />
      <FormTextField
        control={form.control}
        name="whatsapp"
        label="WhatsApp নম্বর"
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        maxLength={20}
      />
      <FormTextField
        control={form.control}
        name="email"
        label="ইমেইল"
        placeholder="support@mistri24seven.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={254}
      />
      <FormTextField
        control={form.control}
        name="hours"
        label="কখন যোগাযোগ করা যাবে"
        placeholder="প্রতিদিন সকাল ৯টা থেকে রাত ৯টা"
        maxLength={100}
      />
      <FormTextField
        control={form.control}
        name="address"
        label="অফিসের ঠিকানা"
        multiline
        maxLength={300}
      />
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
