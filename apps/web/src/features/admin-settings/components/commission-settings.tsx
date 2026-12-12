'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  calculateCommission,
  formatTaka,
  toBanglaDigits,
  type CommissionSettings,
} from '@mistri/shared';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { FormField, describedBy } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatRate } from '@/features/commissions/format';
import { toApiError } from '@/lib/api-error';

import { useCommissionSettings, useUpdateCommissionSettings } from '../hooks';
import {
  changedSettings,
  commissionSettingsFormSchema,
  toFormValues,
  type CommissionSettingsFormValues,
} from '../schemas';

const EXAMPLE_BILL = 100_000;

const FIELDS: readonly {
  name: keyof CommissionSettingsFormValues;
  label: string;
  hint: string;
}[] = [
  {
    name: 'defaultRateBps',
    label: 'কমিশনের হার (%)',
    hint: 'যে কাজের বিভাগে আলাদা হার দেওয়া নেই, সেখানে এটা ধরা হয়। সর্বোচ্চ ৫০%।',
  },
  {
    name: 'dueLimitPoisha',
    label: 'বকেয়ার সর্বোচ্চ সীমা (টাকা)',
    hint: 'মোট বকেয়া এর বেশি হলে মিস্ত্রীকে "সীমা পার" ধরা হয়।',
  },
  {
    name: 'dueMaxDays',
    label: 'বকেয়া রাখার সর্বোচ্চ সময় (দিন)',
    hint: 'সবচেয়ে পুরোনো বকেয়া এর চেয়ে বেশি দিনের হলেও "সীমা পার" ধরা হয়।',
  },
];

/** The default commission rate and the two due limits. */
export function CommissionSettingsCard() {
  const settings = useCommissionSettings();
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
      <span className="sr-only">সেটিং আনা হচ্ছে…</span>
    </div>
  );
}

function SettingsForm({ saved }: { saved: CommissionSettings }) {
  const update = useUpdateCommissionSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CommissionSettingsFormValues, unknown, CommissionSettings>({
    resolver: zodResolver(commissionSettingsFormSchema),
    defaultValues: toFormValues(saved),
    // A refetch brings another admin's change in, without losing what is being typed.
    values: toFormValues(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const { errors } = form.formState;

  const typed = commissionSettingsFormSchema.safeParse(useWatch({ control: form.control }));
  // An invalid form can still be submitted: that is how every message gets shown.
  const unchanged = typed.success && changedSettings(saved, typed.data) === null;

  const submit = form.handleSubmit((next) => {
    setFormError(null);
    const body = changedSettings(saved, next);
    if (!body) return;
    update.mutate(body, {
      onSuccess: (settings) => {
        // Without the option, resetOptions above would keep the typed text as still unsaved.
        form.reset(toFormValues(settings), { keepDirtyValues: false });
        toast.success('সেটিং বদলানো হয়েছে');
      },
      onError: (error) => {
        const apiError = toApiError(error);
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = FIELDS.find(({ name }) => name === path);
          if (!field) continue;
          form.setError(field.name, { type: 'server', message });
          placed = true;
        }
        if (!placed) setFormError(apiError.message);
      },
    });
  });

  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <h2 className="text-lg font-semibold">কমিশন ও বকেয়ার সীমা</h2>
          {FIELDS.map(({ name, label, hint }) => {
            const error = errors[name]?.message;
            return (
              <FormField key={name} id={name} label={label} error={error} hint={hint}>
                <Input
                  id={name}
                  inputMode={name === 'dueMaxDays' ? 'numeric' : 'decimal'}
                  autoComplete="off"
                  className="h-11 sm:max-w-60"
                  aria-invalid={Boolean(error)}
                  aria-describedby={describedBy(name, error, hint)}
                  {...form.register(name)}
                />
              </FormField>
            );
          })}
          {typed.success ? (
            <p aria-live="polite" className="rounded-lg bg-primary/10 p-3">
              {formatTaka(EXAMPLE_BILL)} বিলের কাজে {formatRate(typed.data.defaultRateBps)} হারে
              কমিশন{' '}
              <strong>
                {formatTaka(calculateCommission(EXAMPLE_BILL, typed.data.defaultRateBps))}
              </strong>
              । বকেয়া {formatTaka(typed.data.dueLimitPoisha)}-এর বেশি বা{' '}
              {toBanglaDigits(typed.data.dueMaxDays)} দিনের বেশি পুরোনো হলে &quot;সীমা পার&quot;।
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            নতুন হার শুধু এর পরে নিশ্চিত হওয়া কাজে লাগবে, আগের কমিশন বদলাবে না। বকেয়ার সীমা সব মিস্ত্রীর
            জন্য সাথে সাথে বদলে যাবে।
          </p>
          <FormError message={formError} />
          <Button
            type="submit"
            size="lg"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={update.isPending || unchanged}
          >
            {update.isPending ? 'জমা হচ্ছে…' : 'সেটিং সংরক্ষণ করুন'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
