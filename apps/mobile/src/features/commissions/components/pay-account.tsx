import {
  MOBILE_WALLET_ACCOUNT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  formatPhoneLocal,
  formatTaka,
  toBanglaDigits,
  type PaymentAccounts,
  type SettlementMethod,
} from '@mistri/shared';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

/** What to do in the wallet app for each kind of receiving account. */
const WALLET_STEPS = {
  PERSONAL: 'অ্যাপ থেকে "Send Money" করুন',
  AGENT: 'অ্যাপ থেকে "Cash Out" করুন',
  MERCHANT: 'অ্যাপ থেকে "Payment" করুন',
} as const;

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      <Text variant="label" weight="semibold" selectable style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

/** The platform's account for the chosen method, and how much to send there. */
export function PayAccount({
  method,
  accounts,
  amount,
}: {
  method: SettlementMethod;
  accounts: PaymentAccounts;
  amount: number;
}) {
  const label = PAYMENT_METHOD_LABELS[method];
  const send = `${formatTaka(amount)} পাঠান`;

  if (method === 'BANK_TRANSFER') {
    const bank = accounts.BANK_TRANSFER;
    if (!bank) return null;
    return (
      <View style={styles.box}>
        <Text weight="semibold">এই অ্যাকাউন্টে {send}</Text>
        <Line label="ব্যাংক" value={bank.bankName} />
        <Line label="শাখা" value={bank.branch} />
        <Line label="অ্যাকাউন্টের নাম" value={bank.accountName} />
        <Line label="অ্যাকাউন্ট নম্বর" value={bank.accountNumber} />
        {bank.routingNumber ? <Line label="রাউটিং নম্বর" value={bank.routingNumber} /> : null}
      </View>
    );
  }

  const wallet = accounts[method];
  if (!wallet) return null;
  return (
    <View style={styles.box}>
      <Text weight="semibold">
        {label} নম্বরে {send}
      </Text>
      <Text variant="title" color="primary" selectable>
        {toBanglaDigits(formatPhoneLocal(wallet.number))}
      </Text>
      <Text variant="label" color="textMuted">
        {MOBILE_WALLET_ACCOUNT_TYPE_LABELS[wallet.type]} · {label} {WALLET_STEPS[wallet.type]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.xs,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  value: { flexShrink: 1, textAlign: 'right' },
});
