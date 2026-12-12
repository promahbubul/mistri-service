import { formatTaka, toBanglaDigits, type EarningsResponse } from '@mistri/shared';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { formatMonth } from '@/lib/format';
import { spacing } from '@/theme';

/** One row per month, newest first (the api sends the oldest first). */
export function MonthList({ months }: { months: EarningsResponse['months'] }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        মাস অনুযায়ী আয়
      </Text>
      <Card style={styles.card}>
        {[...months].reverse().map((month) => (
          <View key={month.month} style={styles.row}>
            <View style={styles.flex}>
              <Text variant="label">{formatMonth(month.month)}</Text>
              <Text variant="caption" color="textMuted">
                {month.jobs > 0
                  ? `${toBanglaDigits(month.jobs)}টি কাজ · বিল ${formatTaka(month.gross)} · কমিশন ${formatTaka(month.commission)}`
                  : 'কোনো কাজ নেই'}
              </Text>
            </View>
            <Text weight="semibold" color={month.jobs > 0 ? 'primary' : 'textMuted'}>
              {formatTaka(month.net)}
            </Text>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
