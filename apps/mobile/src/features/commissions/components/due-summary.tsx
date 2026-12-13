import { formatTaka, toBanglaDigits, type CommissionsResponse } from '@mistri/shared';
import { router } from 'expo-router';
import { HandCoins, TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { formatDate } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

/** Total due, how many jobs, since when, the red warning when past the limit, and "pay". */
export function DueSummary({ meta }: { meta: CommissionsResponse['meta'] }) {
  const hasDue = meta.dueTotal > 0;
  return (
    <Card>
      <View style={styles.row}>
        <HandCoins size={22} color={hasDue ? colors.danger : colors.primary} />
        <Text variant="label" color="textMuted">
          মোট কমিশন বকেয়া
        </Text>
      </View>
      <Text variant="title" color={hasDue ? 'danger' : 'primary'}>
        {formatTaka(meta.dueTotal)}
      </Text>
      {hasDue ? (
        <Text variant="label" color="textMuted">
          {toBanglaDigits(meta.dueCount)}টি কাজের কমিশন
          {meta.oldestDueAt ? ` · সবচেয়ে পুরোনোটা ${formatDate(meta.oldestDueAt)}-এর` : ''}
        </Text>
      ) : (
        <Text variant="label" color="textMuted">
          কোনো বকেয়া নেই। ধন্যবাদ!
        </Text>
      )}
      {meta.overdue ? (
        <View style={styles.alert} accessibilityRole="alert">
          <TriangleAlert size={20} color={colors.dangerForeground} />
          <Text variant="label" color="dangerForeground" style={styles.flex}>
            বকেয়ার সীমা পার হয়েছে। দ্রুত পরিশোধ করুন, নইলে অ্যাকাউন্ট সাময়িক নিষ্ক্রিয় হতে পারে।
          </Text>
        </View>
      ) : null}
      {hasDue ? (
        <Button
          title="বকেয়া পরিশোধ করুন"
          variant={meta.overdue ? 'danger' : 'action'}
          fullWidth
          onPress={() => router.push('/commissions/pay')}
        />
      ) : null}
      <Text variant="caption" color="textMuted">
        গ্রাহক টাকা আপনাকে সরাসরি দেন, তাই প্রতিটা নিশ্চিত কাজের কমিশন বকেয়া হিসেবে জমা হয়।
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  alert: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  flex: { flex: 1 },
});
