import {
  MOBILE_WALLET_METHODS,
  PAYMENT_METHOD_LABELS,
  type Order,
  type PaymentAccounts,
} from '@/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { PayAccount } from '@/features/commissions/components/pay-account';
import { usePaymentAccounts } from '@/features/commissions/hooks';
import { toApiError } from '@/lib/api-error';
import { callSupport, supportPhoneLabel } from '@/lib/support';
import { colors, spacing } from '@/theme';

import { useResubmitPayment } from '../hooks';
import { RESUBMIT_FIELDS, resubmitSchema, toResubmitBody, type ResubmitValues } from '../orders';

import { WalletFields, type Wallet } from './wallet-fields';

/** The admin found no money for the TrxID: say so, and take a new one. */
export function ResubmitPayment({ order }: { order: Order }) {
  const accounts = usePaymentAccounts();
  const wallets = MOBILE_WALLET_METHODS.filter((method) => accounts.data?.[method] !== undefined);
  return (
    <Card style={styles.card}>
      <View style={styles.intro} accessibilityRole="alert">
        <Text variant="heading" color="danger">
          আপনার টাকা মেলেনি
        </Text>
        <Text>
          {PAYMENT_METHOD_LABELS[order.paymentMethod]} TrxID{' '}
          <Text weight="semibold">{order.trxId}</Text> দিয়ে অ্যাডমিন কোনো টাকা খুঁজে পাননি।
        </Text>
        <Text>TrxID ভুল লিখে থাকলে ঠিকটা দিন, আবার টাকা পাঠাতে হবে না।</Text>
      </View>
      {supportPhoneLabel ? (
        <Button
          title={`বুঝতে না পারলে ফোন করুন: ${supportPhoneLabel}`}
          variant="outline"
          fullWidth
          onPress={callSupport}
        />
      ) : null}
      {accounts.isPending ? (
        <ActivityIndicator color={colors.primary} accessibilityLabel="লোড হচ্ছে" />
      ) : !accounts.data ? (
        <ErrorState
          message={toApiError(accounts.error).message}
          onRetry={() => void accounts.refetch()}
          retrying={accounts.isRefetching}
        />
      ) : wallets.length === 0 ? (
        <Text color="textMuted">এখন মোবাইলে টাকা নেওয়া বন্ধ আছে।</Text>
      ) : (
        <ResubmitForm order={order} accounts={accounts.data} wallets={wallets} />
      )}
    </Card>
  );
}

function ResubmitForm({
  order,
  accounts,
  wallets,
}: {
  order: Order;
  accounts: PaymentAccounts;
  wallets: Wallet[];
}) {
  const resubmit = useResubmitPayment(order.id);
  const [formError, setFormError] = useState<string | null>(null);
  const [showAccount, setShowAccount] = useState(false);
  const form = useForm<ResubmitValues>({
    resolver: zodResolver(resubmitSchema),
    defaultValues: {
      paymentMethod: wallets.find((method) => method === order.paymentMethod) ?? wallets[0],
      trxId: '',
      senderAccount: '',
      proof: null,
    },
    mode: 'onTouched',
  });
  const { control, handleSubmit, setError, setValue, trigger } = form;
  const { errors } = form.formState;
  const wallet = useWatch({ control, name: 'paymentMethod' });

  const submit = handleSubmit((values) => {
    setFormError(null);
    resubmit.mutate(toResubmitBody(values), {
      onError: (error) => {
        const apiError = toApiError(error);
        if (apiError.code === 'TRX_ID_ALREADY_USED') {
          setError('trxId', { type: 'server', message: apiError.message });
          return;
        }
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = RESUBMIT_FIELDS[path.split('.')[0] ?? ''];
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
      <View style={styles.wrap}>
        {wallets.map((value) => (
          <Chip
            key={value}
            label={PAYMENT_METHOD_LABELS[value]}
            selected={wallet === value}
            onPress={() => {
              setValue('paymentMethod', value);
              // The sender number's rule depends on the method.
              if (errors.senderAccount) void trigger('senderAccount');
            }}
          />
        ))}
      </View>
      <FormError message={errors.paymentMethod?.message} />
      {showAccount ? (
        <PayAccount method={wallet} accounts={accounts} amount={order.total} />
      ) : (
        <Button
          title="এখনো টাকা পাঠাননি? নম্বর দেখুন"
          variant="ghost"
          onPress={() => setShowAccount(true)}
        />
      )}
      <WalletFields
        control={control}
        wallet={wallet}
        names={{ trxId: 'trxId', senderAccount: 'senderAccount', proof: 'proof' }}
      />
      <FormError message={formError} />
      <Button
        title="নতুন TrxID পাঠান"
        variant="action"
        fullWidth
        loading={resubmit.isPending}
        onPress={() => void submit()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, borderWidth: 1, borderColor: colors.danger },
  intro: { gap: spacing.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
