import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@mistri/shared';
import { router } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

/** Red warning when commission is overdue (contract: `commission.overdue`), with "pay now". */
export function OverdueBanner({ commission }: { commission: WorkerDashboard['commission'] }) {
  if (!commission.overdue) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <TriangleAlert size={22} color={colors.dangerForeground} />
      <View style={styles.text}>
        <Text weight="semibold" color="dangerForeground">
          কমিশন বকেয়া মেয়াদ পার হয়েছে
        </Text>
        <Text variant="label" color="dangerForeground">
          {toBanglaDigits(commission.dueCount)}টি কাজের {formatTaka(commission.dueTotal)} দ্রুত পরিশোধ
          করুন, নইলে অ্যাকাউন্ট সাময়িক নিষ্ক্রিয় হতে পারে।
        </Text>
        <Button
          title="এখনই পরিশোধ করুন"
          variant="outline"
          onPress={() => router.push('/commissions/pay')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.danger,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  text: { flex: 1, gap: spacing.xs },
});
