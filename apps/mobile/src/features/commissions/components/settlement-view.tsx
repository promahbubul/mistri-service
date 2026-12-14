import { zodResolver } from '@hookform/resolvers/zod';
import {
  MOBILE_WALLET_METHODS,
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_METHODS,
  SETTLEMENT_STATUS_LABELS,
  formatTaka,
  toBanglaDigits,
  type Commission,
  type CreateSettlementData,
  type PaymentAccounts,
  type Settlement,
  type SettlementMethod,
} from '@/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Square, SquareCheckBig, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';
import { images } from '@/theme/images';

import {
  commissionQueryKeys,
  useCreateSettlement,
  useDueCommissions,
  usePaymentAccounts,
} from '../hooks';
import {
  chosenCommissions,
  emptySettlementForm,
  isPayable,
  settlementFormSchema,
  sumAmounts,
  type SettlementFormValues,
} from '../schemas';

import { PayAccount } from './pay-account';

const isWallet = (method: SettlementMethod | null) =>
  method !== null && (MOBILE_WALLET_METHODS as readonly SettlementMethod[]).includes(method);

const leave = () => (router.canGoBack() ? router.back() : router.replace('/commissions'));

/** "বকেয়া পরিশোধ": choose dues, send the money to the platform, then give the TrxID. */
export function SettlementView() {
  const due = useDueCommissions();
  const accounts = usePaymentAccounts();
  const [done, setDone] = useState<Settlement | null>(null);

  const header = (
    <>
      <BackButton fallback="/commissions" />
      <Text variant="title" accessibilityRole="header">
        বকেয়া পরিশোধ
      </Text>
    </>
  );

  if (done) {
    return (
      <Screen>
        {header}
        <Submitted settlement={done} />
      </Screen>
    );
  }
  // Checked by data, not by status: a failed refetch must not throw away a half-filled form.
  const failed = [due, accounts].filter((query) => !query.data && query.isError);
  if (failed.length === 0 && (!due.data || !accounts.data)) {
    return (
      <Screen>
        {header}
        <ActivityIndicator
          style={styles.loading}
          color={colors.primary}
          accessibilityLabel="বকেয়ার হিসাব আনা হচ্ছে"
        />
      </Screen>
    );
  }
  if (!due.data || !accounts.data) {
    return (
      <Screen>
        {header}
        <ErrorState
          message={toApiError(failed[0]?.error).message}
          onRetry={() => failed.forEach((query) => void query.refetch())}
          retrying={failed.some((query) => query.isRefetching)}
        />
      </Screen>
    );
  }

  const paymentAccounts = accounts.data;
  const payable = due.data.data.filter(isPayable);
  const waiting = due.data.data.filter((commission) => !isPayable(commission));
  const methods = SETTLEMENT_METHODS.filter((method) => paymentAccounts[method] !== undefined);

  return (
    <Screen>
      {header}
      {payable.length === 0 ? (
        <EmptyState
          illustration={images.empty.earnings}
          icon={Wallet}
          title="পরিশোধ করার মতো বকেয়া নেই"
          description={
            waiting.length > 0
              ? 'আপনার পাঠানো টাকা অ্যাডমিন মিলিয়ে দেখছেন। যাচাই হলে বকেয়া "পরিশোধিত" হবে।'
              : 'এখন আপনার কোনো কমিশন বকেয়া নেই।'
          }
          actionLabel="কমিশনের তালিকা"
          onAction={leave}
        />
      ) : methods.length === 0 ? (
        <EmptyState
          illustration={images.system.error}
          icon={Wallet}
          title="এখন অ্যাপ থেকে পরিশোধ করা যাচ্ছে না"
          description="প্ল্যাটফর্মের কোনো পেমেন্ট অ্যাকাউন্ট দেওয়া নেই। অ্যাডমিনের সাথে যোগাযোগ করুন।"
        />
      ) : (
        <PayForm
          payable={payable}
          waitingCount={waiting.length}
          methods={methods}
          accounts={paymentAccounts}
          onDone={setDone}
        />
      )}
    </Screen>
  );
}

function PayForm({
  payable,
  waitingCount,
  methods,
  accounts,
  onDone,
}: {
  payable: Commission[];
  waitingCount: number;
  methods: SettlementMethod[];
  accounts: PaymentAccounts;
  onDone: (settlement: Settlement) => void;
}) {
  const queryClient = useQueryClient();
  const mutation = useCreateSettlement();
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setError, trigger, getFieldState, formState } = useForm<
    SettlementFormValues,
    unknown,
    CreateSettlementData
  >({
    resolver: zodResolver(settlementFormSchema(payable)),
    defaultValues: emptySettlementForm(payable.map((commission) => commission.id)),
    mode: 'onTouched',
  });
  const [commissionIds, method] = useWatch({ control, name: ['commissionIds', 'method'] });
  const amount = sumAmounts(chosenCommissions(payable, commissionIds));
  const wallet = isWallet(method);

  const send = handleSubmit((body) => {
    setFormError(null);
    mutation.mutate(body, {
      onSuccess: onDone,
      onError: (error) => {
        const apiError = toApiError(error);
        if (
          apiError.code === 'COMMISSION_NOT_DUE' ||
          apiError.code === 'SETTLEMENT_AMOUNT_MISMATCH'
        ) {
          // The dues changed meanwhile (e.g. one was waived): show them as they are now.
          void queryClient.invalidateQueries({ queryKey: commissionQueryKeys.all });
        }
        if (apiError.code === 'TRX_ID_ALREADY_USED') {
          setError('trxId', { type: 'server', message: apiError.message });
          return;
        }
        const fields = {
          commissionIds: 'commissionIds',
          method: 'method',
          trxId: 'trxId',
          senderAccount: 'senderAccount',
          proofKey: 'proof',
          note: 'note',
        } as const;
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = fields[path.split('.')[0] as keyof typeof fields];
          if (field) {
            setError(field, { type: 'server', message });
            placed = true;
          }
        }
        if (!placed) setFormError(apiError.message);
      },
    });
  });

  return (
    <>
      <Card>
        <Text variant="heading">১. কোন বকেয়া পরিশোধ করবেন</Text>
        <Controller
          control={control}
          name="commissionIds"
          render={({ field, fieldState }) => (
            <View style={styles.list}>
              {payable.map((commission) => {
                const selected = field.value.includes(commission.id);
                return (
                  <DueRow
                    key={commission.id}
                    commission={commission}
                    selected={selected}
                    onToggle={() => {
                      field.onChange(
                        selected
                          ? field.value.filter((id) => id !== commission.id)
                          : [...field.value, commission.id],
                      );
                      field.onBlur();
                    }}
                  />
                );
              })}
              {fieldState.error?.message ? (
                <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
                  {fieldState.error.message}
                </Text>
              ) : null}
            </View>
          )}
        />
        {waitingCount > 0 ? (
          <Text variant="caption" color="textMuted">
            আরও {toBanglaDigits(waitingCount)}টি বকেয়ার টাকা আগেই পাঠিয়েছেন, সেগুলো{' '}
            {SETTLEMENT_STATUS_LABELS.PENDING}। আবার দিতে হবে না।
          </Text>
        ) : null}
        <View style={styles.total}>
          <Text weight="semibold">মোট পাঠাবেন</Text>
          <Text variant="title" color="danger">
            {formatTaka(amount)}
          </Text>
        </View>
      </Card>

      <Card>
        <Text variant="heading">২. কোথায় পাঠাবেন</Text>
        <Controller
          control={control}
          name="method"
          render={({ field, fieldState }) => (
            <>
              <View style={styles.wrap}>
                {methods.map((value) => (
                  <Chip
                    key={value}
                    label={PAYMENT_METHOD_LABELS[value]}
                    selected={field.value === value}
                    onPress={() => {
                      field.onChange(value);
                      field.onBlur();
                      // The sender number's rule depends on the method.
                      if (getFieldState('senderAccount').isTouched || formState.isSubmitted) {
                        void trigger('senderAccount');
                      }
                    }}
                  />
                ))}
              </View>
              {fieldState.error?.message ? (
                <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
                  {fieldState.error.message}
                </Text>
              ) : null}
            </>
          )}
        />
        {method ? <PayAccount method={method} accounts={accounts} amount={amount} /> : null}
      </Card>

      <Card>
        <Text variant="heading">৩. পাঠানোর তথ্য দিন</Text>
        <Text variant="label" color="textMuted">
          টাকা পাঠানোর পর যে মেসেজ আসে, সেখানে TrxID (ট্রানজ্যাকশন আইডি) থাকে। অ্যাডমিন এটা দিয়ে টাকা
          মিলিয়ে দেখবেন।
        </Text>
        <FormError message={formError} />
        <FormTextField
          control={control}
          name="trxId"
          label="TrxID"
          placeholder="যেমন: 9A7B6C5D4E"
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <FormTextField
          control={control}
          name="senderAccount"
          label={wallet ? 'যে নম্বর থেকে পাঠিয়েছেন' : 'যে অ্যাকাউন্ট থেকে পাঠিয়েছেন'}
          placeholder={
            method === 'ROCKET'
              ? 'যেমন: ০১৭১২৩৪৫৬৭৮৯ (১২ সংখ্যা)'
              : wallet
                ? 'যেমন: ০১৭১২৩৪৫৬৭৮'
                : 'ব্যাংক আর অ্যাকাউন্ট নম্বর'
          }
          keyboardType={wallet ? 'phone-pad' : 'default'}
          autoCorrect={false}
        />
        <Controller
          control={control}
          name="proof"
          render={({ field, fieldState }) => (
            <PhotoField
              label="টাকা পাঠানোর স্ক্রিনশট (ইচ্ছা হলে)"
              hint="থাকলে অ্যাডমিন দ্রুত মিলিয়ে নিতে পারবেন।"
              purpose="PAYMENT_PROOF"
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <FormTextField
          control={control}
          name="note"
          label="নোট (ইচ্ছা হলে)"
          placeholder="অ্যাডমিনকে কিছু জানাতে চাইলে লিখুন"
          multiline
          textAlignVertical="top"
          numberOfLines={2}
        />
      </Card>

      <Button
        title={`${formatTaka(amount)} পরিশোধের তথ্য জমা দিন`}
        variant="action"
        fullWidth
        loading={mutation.isPending}
        onPress={() => void send()}
      />
    </>
  );
}

function DueRow({
  commission,
  selected,
  onToggle,
}: {
  commission: Commission;
  selected: boolean;
  onToggle: () => void;
}) {
  const Icon = selected ? SquareCheckBig : Square;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${commission.bookingNo}, ${commission.skill.nameBn}, ${formatTaka(commission.amount)}`}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.row,
        selected && styles.rowSelected,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={22} color={selected ? colors.primary : colors.textMuted} />
      <View style={styles.flex}>
        <Text variant="label" weight="semibold">
          {commission.skill.nameBn}
        </Text>
        <Text variant="caption" color="textMuted">
          {commission.bookingNo} · {formatDate(commission.confirmedAt)}
        </Text>
        {commission.settlementStatus === 'REJECTED' ? (
          <Text variant="caption" color="danger">
            আগের পরিশোধ {SETTLEMENT_STATUS_LABELS.REJECTED}
          </Text>
        ) : null}
      </View>
      <Text weight="semibold">{formatTaka(commission.amount)}</Text>
    </Pressable>
  );
}

function Submitted({ settlement }: { settlement: Settlement }) {
  return (
    <Card style={styles.done}>
      <Image
        source={images.status.paymentSubmitted}
        style={styles.donePicture}
        contentFit="contain"
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text variant="heading" style={styles.center}>
        পরিশোধের তথ্য জমা হয়েছে
      </Text>
      <Text color="textMuted" style={styles.center}>
        {PAYMENT_METHOD_LABELS[settlement.method]}-এ {formatTaka(settlement.amount)}, TrxID{' '}
        {settlement.trxId}। অ্যাডমিন টাকা মিলিয়ে নিলে বকেয়াগুলো &quot;পরিশোধিত&quot; হবে। ততক্ষণ সেগুলো
        &quot;{SETTLEMENT_STATUS_LABELS.PENDING}&quot; দেখাবে।
      </Text>
      <Button title="কমিশনের তালিকায় ফিরুন" fullWidth onPress={leave} />
    </Card>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xl },
  donePicture: { width: 140, height: 140 },
  list: { gap: spacing.sm },
  row: {
    minHeight: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.85 },
  flex: { flex: 1 },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  done: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  center: { textAlign: 'center' },
});
