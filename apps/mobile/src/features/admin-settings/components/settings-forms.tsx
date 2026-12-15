import { zodResolver } from '@hookform/resolvers/zod';
import {
  calculateCommission,
  formatTaka,
  toBanglaDigits,
  type CommissionSettings,
  type ShopSettings,
} from '@/contracts';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { formatRate } from '@/features/commissions/components/commission-card';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import {
  useCommissionSettings,
  useShopSettings,
  useUpdateCommissionSettings,
  useUpdateShopSettings,
} from '../hooks';
import {
  changedSettings,
  commissionSettingsFormSchema,
  shopSettingsFormSchema,
  toFormValues,
  toShopForm,
  type CommissionSettingsFormValues,
  type ShopSettingsFormValues,
} from '../schemas';

const EXAMPLE_BILL = 100_000;
const COMMISSION_FIELDS = ['defaultRateBps', 'dueLimitPoisha', 'dueMaxDays'] as const;

/** Loading and error of one settings card; the form once the saved values are in. */
function Loaded<T>({
  query,
  children,
}: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
}) {
  if (query.data) return children(query.data);
  if (query.isError) {
    return (
      <ErrorState
        message={toApiError(query.error).message}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    );
  }
  return (
    <Card>
      <ActivityIndicator color={colors.primary} accessibilityLabel="সেটিং আনা হচ্ছে" />
    </Card>
  );
}

/** The default commission rate and the two due limits. */
export function CommissionSettingsCard() {
  return (
    <Loaded query={useCommissionSettings()}>{(saved) => <CommissionForm saved={saved} />}</Loaded>
  );
}

function CommissionForm({ saved }: { saved: CommissionSettings }) {
  const update = useUpdateCommissionSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const form = useForm<CommissionSettingsFormValues, unknown, CommissionSettings>({
    resolver: zodResolver(commissionSettingsFormSchema),
    defaultValues: toFormValues(saved),
    // A refetch brings another admin's change in, without losing what is being typed.
    values: toFormValues(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });
  const typed = commissionSettingsFormSchema.safeParse(useWatch({ control: form.control }));

  const submit = form.handleSubmit((next) => {
    setFormError(null);
    setDone(false);
    const body = changedSettings(saved, next);
    if (!body) {
      setFormError('কিছু বদলানো হয়নি।');
      return;
    }
    update.mutate(body, {
      onSuccess: (settings) => {
        // Without the option, resetOptions above would keep the typed text as still unsaved.
        form.reset(toFormValues(settings), { keepDirtyValues: false });
        setDone(true);
      },
      onError: (error) => setFormError(applyApiError(error, COMMISSION_FIELDS, form.setError)),
    });
  });

  return (
    <Card>
      <Text variant="heading">কমিশন ও বকেয়ার সীমা</Text>
      <FormTextField
        control={form.control}
        name="defaultRateBps"
        label="কমিশনের হার (%)"
        keyboardType="decimal-pad"
        hint="যে কাজের বিভাগে আলাদা হার দেওয়া নেই, সেখানে এটা ধরা হয়। সর্বোচ্চ ৫০%।"
      />
      <FormTextField
        control={form.control}
        name="dueLimitPoisha"
        label="বকেয়ার সর্বোচ্চ সীমা (টাকা)"
        keyboardType="decimal-pad"
        hint='মোট বকেয়া এর বেশি হলে মিস্ত্রীকে "সীমা পার" ধরা হয়।'
      />
      <FormTextField
        control={form.control}
        name="dueMaxDays"
        label="বকেয়া রাখার সর্বোচ্চ সময় (দিন)"
        keyboardType="number-pad"
        hint='সবচেয়ে পুরোনো বকেয়া এর চেয়ে বেশি দিনের হলেও "সীমা পার" ধরা হয়।'
      />
      {typed.success ? (
        <View style={styles.example} accessibilityLiveRegion="polite">
          <Text>
            {`${formatTaka(EXAMPLE_BILL)} বিলের কাজে ${formatRate(typed.data.defaultRateBps)} হারে কমিশন `}
            <Text weight="semibold">
              {formatTaka(calculateCommission(EXAMPLE_BILL, typed.data.defaultRateBps))}
            </Text>
            {`। বকেয়া ${formatTaka(typed.data.dueLimitPoisha)}-এর বেশি বা ${toBanglaDigits(typed.data.dueMaxDays)} দিনের বেশি পুরোনো হলে "সীমা পার"।`}
          </Text>
        </View>
      ) : null}
      <Text variant="caption" color="textMuted">
        নতুন হার শুধু এর পরে নিশ্চিত হওয়া কাজে লাগবে, আগের কমিশন বদলাবে না। বকেয়ার সীমা সব মিস্ত্রীর জন্য
        সাথে সাথে বদলে যাবে।
      </Text>
      <FormError message={formError} />
      {done ? (
        <Text variant="caption" color="primary">
          সেটিং বদলানো হয়েছে।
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

/** What home delivery costs in the shop. */
export function ShopSettingsCard() {
  return <Loaded query={useShopSettings()}>{(saved) => <ShopForm saved={saved} />}</Loaded>;
}

function ShopForm({ saved }: { saved: ShopSettings }) {
  const update = useUpdateShopSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const form = useForm<ShopSettingsFormValues, unknown, ShopSettings>({
    resolver: zodResolver(shopSettingsFormSchema),
    defaultValues: toShopForm(saved),
    values: toShopForm(saved),
    resetOptions: { keepDirtyValues: true },
    mode: 'onTouched',
  });

  const submit = form.handleSubmit((next) => {
    setFormError(null);
    setDone(false);
    if (next.homeDeliveryFee === saved.homeDeliveryFee) {
      setFormError('কিছু বদলানো হয়নি।');
      return;
    }
    update.mutate(next, {
      onSuccess: (settings) => {
        form.reset(toShopForm(settings), { keepDirtyValues: false });
        setDone(true);
      },
      onError: (problem) =>
        setFormError(applyApiError(problem, ['homeDeliveryFee'], form.setError)),
    });
  });

  return (
    <Card>
      <Text variant="heading">শপ</Text>
      <FormTextField
        control={form.control}
        name="homeDeliveryFee"
        label="বাড়িতে ডেলিভারির চার্জ (টাকা)"
        keyboardType="decimal-pad"
        hint="শূন্য দিলে ডেলিভারি ফ্রি। সর্বোচ্চ ৳১,০০০।"
      />
      <Text variant="caption" color="textMuted">
        {'এখন চলছে '}
        <Text variant="caption" weight="semibold">
          {saved.homeDeliveryFee === 0 ? 'ফ্রি' : formatTaka(saved.homeDeliveryFee)}
        </Text>
        । নতুন চার্জ শুধু এর পরের অর্ডারে লাগবে, আগের অর্ডার বদলাবে না।
      </Text>
      <FormError message={formError} />
      {done ? (
        <Text variant="caption" color="primary">
          ডেলিভারি চার্জ বদলানো হয়েছে।
        </Text>
      ) : null}
      <Button
        title="চার্জ সংরক্ষণ করুন"
        fullWidth
        loading={update.isPending}
        onPress={() => void submit()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  example: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md },
});
