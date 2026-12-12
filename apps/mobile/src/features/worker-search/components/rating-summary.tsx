import { toBanglaDigits, type RatingBreakdown } from '@mistri/shared';
import { Star } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

const STARS = ['5', '4', '3', '2', '1'] as const;

/** Average on the left, one bar per star on the right. */
export function RatingSummary({
  avgRating,
  ratingCount,
  breakdown,
}: {
  avgRating: number;
  ratingCount: number;
  breakdown: RatingBreakdown;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.average}>
        <Text variant="title">{toBanglaDigits(avgRating.toFixed(1))}</Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              size={12}
              color={colors.action}
              fill={n <= Math.round(avgRating) ? colors.action : 'transparent'}
            />
          ))}
        </View>
        <Text variant="caption" color="textMuted">
          {toBanglaDigits(ratingCount)}টি রেটিং
        </Text>
      </View>
      <View style={styles.bars}>
        {STARS.map((star) => {
          const count = breakdown[star];
          const share = ratingCount > 0 ? count / ratingCount : 0;
          return (
            <View key={star} style={styles.barRow} accessibilityLabel={`${star} তারা: ${count}টি`}>
              <Text variant="caption" style={styles.starLabel}>
                {toBanglaDigits(star)}
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(share * 100)}%` }]} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  average: { alignItems: 'center', gap: 2 },
  stars: { flexDirection: 'row', gap: 1 },
  bars: { flex: 1, gap: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  starLabel: { width: 12 },
  track: { flex: 1, height: 6, borderRadius: radius.full, backgroundColor: colors.muted },
  fill: { height: 6, borderRadius: radius.full, backgroundColor: colors.action },
});
