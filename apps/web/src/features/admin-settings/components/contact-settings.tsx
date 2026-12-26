'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type ContactSettings } from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { applyApiError } from '@/features/auth/errors';
import { toApiError } from '@/lib/api-error';

import { useContactSettings, useUpdateContactSettings } from '../hooks';
import {
  contactSettingsFormSchema,
  toContactForm,
  type ContactSettingsFormValues,
} from '../schemas';

const FIELDS = ['phone', 'whatsapp', 'email', 'address', 'hours'] as const;

const SINGLE_LINE = [
  {
    id: 'phone',
    label: 'সাপোর্ট নম্বর',
    type: 'tel',
    placeholder: '01XXXXXXXXX',
    hint: 'যোগাযোগ পাতায় আর অ্যাপে দেখাবে। খালি রাখলে সুরক্ষার সেটিংয়ের নম্বর দেখাবে।',
  },
  { id: 'whatsapp', label: 'WhatsApp নম্বর', type: 'tel', placeholder: '01XXXXXXXXX', hint: '' },
  {
    id: 'email',
    label: 'ইমেইল',
    type: 'email',
    placeholder: 'support@mistri24seven.com',
    hint: '',
  },
  {
    id: 'hours',
    label: 'কখন যোগাযোগ করা যাবে',
    type: 'text',
    placeholder: 'প্রতিদিন সকাল ৯টা থেকে রাত ৯টা',
    hint: '',
  },
] as const;

/** Phone, WhatsApp, email, address and hours shown on the contact page and in the apps. */
export function ContactSettingsCard() {
  const settings = useContactSettings();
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
      <span className="sr-only">যোগাযোগের তথ্য আনা হচ্ছে…</span>
    </div>
  );
}

function SettingsForm({ saved }: { saved: ContactSettings }) {
  const update = useUpdateContactSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ContactSettingsFormValues, unknown, ContactSettings>({
    resolver: zodResolver(contactSettingsFormSchema),
    defaultValues: toContactForm(saved),
    // A refetch brings another admin's change in, without losing what is being typed.
    values: toContactForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit((next) => {
    setFormError(null);
    update.mutate(next, {
      onSuccess: (settings) => {
        form.reset(toContactForm(settings), { keepDirtyValues: false });
        toast.success('যোগাযোগের তথ্য সংরক্ষণ হয়েছে');
      },
      onError: (problem) => setFormError(applyApiError(problem, FIELDS, form.setError)),
    });
  });

  const addressError = errors.address?.message;
  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">যোগাযোগের তথ্য</h2>
            <p className="text-sm text-muted-foreground">
              যোগাযোগ পাতা, ফুটার আর অ্যাপে এগুলো দেখাবে। যে ঘর খালি, সেটা দেখাবে না।
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {SINGLE_LINE.map(({ id, label, type, placeholder, hint }) => {
              const error = errors[id]?.message;
              return (
                <FormField key={id} id={id} label={label} error={error} hint={hint || undefined}>
                  <Input
                    id={id}
                    type={type}
                    inputMode={type === 'tel' ? 'tel' : undefined}
                    placeholder={placeholder}
                    className="h-11"
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy(id, error, hint || undefined)}
                    {...form.register(id)}
                  />
                </FormField>
              );
            })}
          </div>
          <FormField id="address" label="অফিসের ঠিকানা" error={addressError}>
            <Textarea
              id="address"
              rows={3}
              aria-invalid={Boolean(addressError)}
              aria-describedby={describedBy('address', addressError)}
              {...form.register('address')}
            />
          </FormField>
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
