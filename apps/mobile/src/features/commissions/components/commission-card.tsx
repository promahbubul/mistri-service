import {
  COMMISSION_STATUS_LABELS,
  SETTLEMENT_STATUS_LABELS,
  formatTaka,
  toBanglaDigits,
  type Commission,
} from '@mistri/shared';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { formatDate } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

const STATUS_TONES = { DUE: 'danger', PAID: 'success', WAIVED: 'neutral' } as const;

/** 1000 → "১০%", 1250 → "১২.৫%". */
export const formatRate = (rateBps: number) => `${toBanglaDigits(String(rateBps / 100))}%`;

/** One commission: which job, the bill, the rate and what is owed. */
export function CommissionCard({ commission }: { commission: Commission }) {
  const waiting = commission.status === 'DUE' && commission.settlementStatus === 'PENDING';
  const rejected = commission.status === 'DUE' && commission.settlementStatus === 'REJECTED';
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.skill}>
          <SkillIcon name={commission.skill.icon} size={18} color={colors.primary} />
          <Text variant="heading">{commission.skill.nameBn}</Text>
        </View>
        {waiting ? (
          <Badge label={SETTLEMENT_STATUS_LABELS.PENDING} tone="action" />
        ) : (
          <Badge
            label={COMMISSION_STATUS_LABELS[commission.status]}
            tone={STATUS_TONES[commission.status]}
          />
        )}
      </View>
      <Text variant="label" color="textMuted">
        বিল {formatTaka(commission.baseAmount)} × {formatRate(commission.rateBps)}
      </Text>
      <View style={styles.bottom}>
        <Text variant="caption" color="textMuted">
          {commission.bookingNo} · {formatDate(commission.confirmedAt)}
        </Text>
        <Text
          variant="heading"
          color={commission.status === 'DUE' ? 'danger' : 'text'}
          accessibilityLabel={`কমিশন ${formatTaka(commission.amount)}`}
        >
          {formatTaka(commission.amount)}
        </Text>
      </View>
      {rejected ? (
        <Text variant="caption" color="danger">
          আগের পরিশোধটা অ্যাডমিন মেলাতে পারেননি। আবার পাঠিয়ে সঠিক TrxID দিন।
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  skill: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
