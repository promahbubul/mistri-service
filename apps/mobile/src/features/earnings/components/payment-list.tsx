import {
  PAYMENT_METHOD_LABELS,
  SETTLEMENT_STATUS_LABELS,
  formatTaka,
  type EarningsResponse,
} from '@mistri/shared';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { formatDate } from '@/lib/format';
import { spacing } from '@/theme';

const STATUS_TONES = { PENDING: 'action', VERIFIED: 'success', REJECTED: 'danger' } as const;

/** Commission payments the worker sent in this period, newest first. */
export function PaymentList({ payments }: { payments: EarningsResponse['payments'] }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        কমিশন পরিশোধের হিসাব
      </Text>
      {payments.length === 0 ? (
        <Card>
          <Text color="textMuted">এই সময়ে কোনো কমিশন পরিশোধ পাঠাননি।</Text>
        </Card>
      ) : (
        payments.map((payment) => (
          <Card key={payment.id} style={styles.card}>
            <View style={styles.row}>
              <Text variant="heading">{formatTaka(payment.amount)}</Text>
              <Badge
                label={SETTLEMENT_STATUS_LABELS[payment.status]}
                tone={STATUS_TONES[payment.status]}
              />
            </View>
            <Text variant="label" color="textMuted">
              {PAYMENT_METHOD_LABELS[payment.method]}
              {payment.trxId ? ` · TrxID ${payment.trxId}` : ''}
            </Text>
            <Text variant="caption" color="textMuted">
              পাঠিয়েছেন {formatDate(payment.createdAt)}
              {payment.status === 'VERIFIED' && payment.verifiedAt
                ? ` · যাচাই হয়েছে ${formatDate(payment.verifiedAt)}`
                : ''}
            </Text>
          </Card>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  card: { gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
