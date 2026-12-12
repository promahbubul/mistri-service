import { formatTaka, toBanglaDigits, type EarningsResponse } from '@mistri/shared';
import { Wallet } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { formatDate } from '@/lib/format';
import { colors, spacing } from '@/theme';

/** What the worker keeps, then how it adds up: bill − commission. */
export function EarningsSummary({ report }: { report: EarningsResponse }) {
  const { range, summary } = report;
  return (
    <Card>
      <View style={styles.row}>
        <Wallet size={22} color={colors.primary} />
        <Text variant="label" color="textMuted">
          কমিশন বাদে আপনার আয়
        </Text>
      </View>
      <Text variant="title" color="primary">
        {formatTaka(summary.net)}
      </Text>
      <Text variant="caption" color="textMuted">
        {formatDate(range.from)} – {formatDate(range.to)}
      </Text>
      <View style={styles.lines}>
        <Line label="নিশ্চিত হওয়া কাজ" value={`${toBanglaDigits(summary.jobs)}টি`} />
        <Line label="কাজের মোট বিল" value={formatTaka(summary.gross)} />
        <Line label="প্ল্যাটফর্ম কমিশন" value={`− ${formatTaka(summary.commission)}`} />
      </View>
      <Text variant="caption" color="textMuted">
        গ্রাহক যে কাজ নিশ্চিত করেছেন শুধু সেগুলোই ধরা হয়েছে। বকেয়া কমিশনও বাদ দেওয়া আছে।
      </Text>
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text variant="label" color="textMuted" style={styles.flex}>
        {label}
      </Text>
      <Text variant="label">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  lines: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  flex: { flex: 1 },
});
