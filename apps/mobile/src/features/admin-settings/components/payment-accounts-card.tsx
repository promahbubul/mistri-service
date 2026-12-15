import {
  MOBILE_WALLET_ACCOUNT_TYPES,
  MOBILE_WALLET_ACCOUNT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_METHODS,
  type PaymentAccounts,
  type SettlementMethod,
} from '@/contracts';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { Badge } from '@/components/ui/badge';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { usePaymentAccounts } from '@/features/commissions/hooks';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import { useSavePaymentAccount } from '../hooks';
import {
  accountFields,
  parseAccount,
  toAccountValues,
  type AccountField,
  type AccountValues,
} from '../payment-accounts';

const LABELS: Record<AccountField, string> = {
  number: 'অ্যাকাউন্ট নম্বর',
  type: 'অ্যাকাউন্টের ধরন',
  bankName: 'ব্যাংকের নাম',
  branch: 'শাখা',
  accountName: 'অ্যাকাউন্টের নাম',
  accountNumber: 'অ্যাকাউন্ট নম্বর',
  routingNumber: 'রাউটিং নম্বর (না দিলেও চলবে)',
};

/** Where workers send their commission: one account per method, changed one at a time. */
export function PaymentAccountsCard() {
  const accounts = usePaymentAccounts();
  if (!accounts.data) {
    return accounts.isError ? (
      <ErrorState
        message={toApiError(accounts.error).message}
        onRetry={() => void accounts.refetch()}
        retrying={accounts.isRefetching}
      />
    ) : (
      <Card>
        <ActivityIndicator color={colors.primary} accessibilityLabel="অ্যাকাউন্টের তথ্য আনা হচ্ছে" />
      </Card>
    );
  }
  const saved = accounts.data;
  return (
    <Card>
      <Text variant="heading">কমিশন নেওয়ার অ্যাকাউন্ট</Text>
      <Text variant="caption" color="textMuted">
        মিস্ত্রীরা বকেয়া পরিশোধের সময় এই অ্যাকাউন্টগুলো দেখেন আর এখানেই টাকা পাঠান।
      </Text>
      {SETTLEMENT_METHODS.map((method) => (
        <AccountRow key={method} method={method} saved={saved} />
      ))}
    </Card>
  );
}

type Mode = 'view' | 'edit' | 'turn-off';

function AccountRow({ method, saved }: { method: SettlementMethod; saved: PaymentAccounts }) {
  const [mode, setMode] = useState<Mode>('view');
  const label = PAYMENT_METHOD_LABELS[method];
  const active = saved[method] !== undefined;
  const close = () => setMode('view');

  return (
    <View style={styles.row}>
      <View style={styles.head}>
        <Text variant="label" weight="semibold" style={styles.flex}>
          {label}
        </Text>
        <Badge label={active ? 'চালু' : 'বন্ধ'} tone={active ? 'success' : 'neutral'} />
      </View>
      {active ? (
        <AccountDetails method={method} values={toAccountValues(method, saved)} />
      ) : (
        <Text variant="caption" color="textMuted">
          অ্যাকাউন্ট দেওয়া নেই, তাই মিস্ত্রীরা এই মাধ্যমটা দেখতে পান না।
        </Text>
      )}
      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button
            title={active ? 'বদলান' : 'যোগ করুন'}
            variant="outline"
            fullWidth
            onPress={() => setMode('edit')}
          />
        </View>
        {active ? (
          <View style={styles.flex}>
            <Button
              title="বন্ধ করুন"
              variant="outline"
              fullWidth
              onPress={() => setMode('turn-off')}
            />
          </View>
        ) : null}
      </View>
      {mode === 'edit' ? <AccountSheet method={method} saved={saved} onClose={close} /> : null}
      {mode === 'turn-off' ? (
        <TurnOffSheet
          method={method}
          last={Object.values(saved).filter(Boolean).length === 1}
          onClose={close}
        />
      ) : null}
    </View>
  );
}

const walletTypeLabel = (value: string) => {
  const type = MOBILE_WALLET_ACCOUNT_TYPES.find((name) => name === value);
  return type ? MOBILE_WALLET_ACCOUNT_TYPE_LABELS[type] : value;
};

function AccountDetails({ method, values }: { method: SettlementMethod; values: AccountValues }) {
  return (
    <View style={styles.details}>
      {accountFields(method).map((field) => {
        const value = values[field];
        if (!value) return null;
        return (
          <View key={field}>
            <Text variant="caption" color="textMuted">
              {field === 'routingNumber' ? 'রাউটিং নম্বর' : LABELS[field]}
            </Text>
            <Text weight="semibold">{field === 'type' ? walletTypeLabel(value) : value}</Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Type the account, then read it once more before saving: with a wrong number the workers' money
 * goes to a stranger.
 */
function AccountSheet({
  method,
  saved,
  onClose,
}: {
  method: SettlementMethod;
  saved: PaymentAccounts;
  onClose: () => void;
}) {
  const save = useSavePaymentAccount();
  const [values, setValues] = useState(() => toAccountValues(method, saved));
  const [errors, setErrors] = useState<AccountValues>({});
  const [checked, setChecked] = useState<PaymentAccounts | null>(null);
  const label = PAYMENT_METHOD_LABELS[method];

  const change = (field: AccountField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };
  const next = () => {
    if (!checked) {
      const parsed = parseAccount(method, values);
      if (parsed.ok) setChecked(parsed.accounts);
      else setErrors(parsed.errors);
      return;
    }
    save.mutate({ method, change: checked }, { onSuccess: onClose });
  };

  return (
    <BottomSheet
      visible
      title={`${label} অ্যাকাউন্ট ${saved[method] ? 'বদলান' : 'যোগ করুন'}`}
      onClose={() => !save.isPending && onClose()}
      footer={
        <>
          <View style={styles.flex}>
            <Button
              title={checked ? 'ঠিক করুন' : 'বাতিল'}
              variant="outline"
              fullWidth
              disabled={save.isPending}
              onPress={() => {
                save.reset();
                if (checked) setChecked(null);
                else onClose();
              }}
            />
          </View>
          <View style={styles.flex}>
            {/* Keyed, so a double tap on the first button cannot also press the second. */}
            <Button
              key={checked ? 'save' : 'check'}
              title={checked ? 'ঠিক আছে, সংরক্ষণ করুন' : 'পরের ধাপ'}
              fullWidth
              loading={save.isPending}
              onPress={next}
            />
          </View>
        </>
      }
    >
      {checked ? (
        <View style={styles.check}>
          <Text weight="semibold">আরেকবার মিলিয়ে দেখুন। নম্বর ভুল হলে টাকা অন্যের কাছে যাবে।</Text>
          <AccountDetails method={method} values={toAccountValues(method, checked)} />
        </View>
      ) : (
        <>
          <Text variant="caption" color="textMuted">
            মিস্ত্রীরা বকেয়া পরিশোধের সময় এই তথ্য দেখে টাকা পাঠাবেন।
          </Text>
          {accountFields(method).map((field) => {
            const error = errors[field];
            if (field === 'type') {
              return (
                <View key={field} style={styles.field}>
                  <Text variant="label">{LABELS.type}</Text>
                  <View style={styles.wrap}>
                    {MOBILE_WALLET_ACCOUNT_TYPES.map((type) => (
                      <Chip
                        key={type}
                        label={MOBILE_WALLET_ACCOUNT_TYPE_LABELS[type]}
                        selected={values.type === type}
                        onPress={() => change('type', type)}
                      />
                    ))}
                  </View>
                  {error ? (
                    <Text variant="caption" color="danger">
                      {error}
                    </Text>
                  ) : null}
                </View>
              );
            }
            const numeric = field !== 'bankName' && field !== 'branch' && field !== 'accountName';
            const hint =
              field !== 'number'
                ? undefined
                : method === 'ROCKET'
                  ? 'রকেটের ১২ সংখ্যার নম্বর'
                  : '১১ সংখ্যার মোবাইল নম্বর';
            return (
              <TextField
                key={field}
                label={LABELS[field]}
                hint={hint}
                error={error}
                value={values[field] ?? ''}
                onChangeText={(value) => change(field, value)}
                keyboardType={numeric ? 'number-pad' : 'default'}
                autoCorrect={false}
              />
            );
          })}
        </>
      )}
      <FormError message={save.isError ? toApiError(save.error).message : null} />
    </BottomSheet>
  );
}

function TurnOffSheet({
  method,
  last,
  onClose,
}: {
  method: SettlementMethod;
  last: boolean;
  onClose: () => void;
}) {
  const save = useSavePaymentAccount();
  const label = PAYMENT_METHOD_LABELS[method];
  return (
    <ConfirmSheet
      title={`${label} অ্যাকাউন্ট বন্ধ করবেন?`}
      confirm="হ্যাঁ, বন্ধ করুন"
      danger
      pending={save.isPending}
      formError={save.isError ? toApiError(save.error).message : null}
      onConfirm={() => save.mutate({ method, change: undefined }, { onSuccess: onClose })}
      onClose={() => !save.isPending && onClose()}
    >
      <Text>
        {last
          ? 'এটাই শেষ চালু অ্যাকাউন্ট। বন্ধ করলে মিস্ত্রীরা বকেয়া পরিশোধই করতে পারবেন না। '
          : `বন্ধ করলে মিস্ত্রীরা আর ${label} অ্যাকাউন্টটা দেখতে পাবেন না। `}
        অ্যাকাউন্টের তথ্য মুছে যাবে, আবার চালু করতে নতুন করে লিখতে হবে।
      </Text>
    </ConfirmSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  details: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  check: {
    gap: spacing.md,
    backgroundColor: colors.actionSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  field: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
