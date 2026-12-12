'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { formatTaka, type ShopSettings } from '@mistri/shared';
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
import { useShopSettings } from '@/features/shop/hooks';
import { toApiError } from '@/lib/api-error';

import { useUpdateShopSettings } from '../hooks';
import { shopSettingsFormSchema, toShopForm, type ShopSettingsFormValues } from '../schemas';

const HINT = 'শূন্য দিলে ডেলিভারি ফ্রি। সর্বোচ্চ ৳১,০০০।';

/** What home delivery costs in the shop. */
export function ShopSettingsCard() {
  const settings = useShopSettings();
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
    <div aria-busy className="h-56 animate-pulse rounded-xl bg-muted">
      <span className="sr-only">শপের সেটিং আনা হচ্ছে…</span>
    </div>
  );
}

function SettingsForm({ saved }: { saved: ShopSettings }) {
  const update = useUpdateShopSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ShopSettingsFormValues, unknown, ShopSettings>({
    resolver: zodResolver(shopSettingsFormSchema),
    defaultValues: toShopForm(saved),
    // A refetch brings another admin's change in, without losing what is being typed.
    values: toShopForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const error = form.formState.errors.homeDeliveryFee?.message;

  const submit = form.handleSubmit((next) => {
    setFormError(null);
    if (next.homeDeliveryFee === saved.homeDeliveryFee) {
      setFormError('কিছু বদলানো হয়নি।');
      return;
    }
    update.mutate(next, {
      onSuccess: (settings) => {
        // Without the option, resetOptions above would keep the typed text as still unsaved.
        form.reset(toShopForm(settings), { keepDirtyValues: false });
        toast.success('ডেলিভারি চার্জ বদলানো হয়েছে');
      },
      onError: (problem) =>
        setFormError(applyApiError(problem, ['homeDeliveryFee'], form.setError)),
    });
  });

  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <h2 className="text-lg font-semibold">শপ</h2>
          <FormField
            id="homeDeliveryFee"
            label="বাড়িতে ডেলিভারির চার্জ (টাকা)"
            error={error}
            hint={HINT}
          >
            <Input
              id="homeDeliveryFee"
              inputMode="decimal"
              autoComplete="off"
              className="h-11 sm:max-w-60"
              aria-invalid={Boolean(error)}
              aria-describedby={describedBy('homeDeliveryFee', error, HINT)}
              {...form.register('homeDeliveryFee')}
            />
          </FormField>
          <p className="text-sm text-muted-foreground">
            এখন চলছে{' '}
            <strong className="text-foreground">
              {saved.homeDeliveryFee === 0 ? 'ফ্রি' : formatTaka(saved.homeDeliveryFee)}
            </strong>
            । নতুন চার্জ শুধু এর পরের অর্ডারে লাগবে, আগের অর্ডার বদলাবে না।
          </p>
          <FormError message={formError} />
          <Button
            type="submit"
            size="lg"
            className="h-11 w-full px-5 sm:w-fit"
            disabled={update.isPending}
          >
            {update.isPending ? 'জমা হচ্ছে…' : 'চার্জ সংরক্ষণ করুন'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
