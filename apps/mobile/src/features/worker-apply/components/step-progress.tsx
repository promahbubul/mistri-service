import { toBanglaDigits } from '@mistri/shared';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

/** "ধাপ ২/৪" with one bar per step, filled up to the current one. */
export function StepProgress({
  step,
  total,
  title,
}: {
  step: number;
  total: number;
  title: string;
}) {
  return (
    <View style={styles.container}>
      <Text variant="caption" color="textMuted">
        ধাপ {toBanglaDigits(step + 1)}/{toBanglaDigits(total)}
      </Text>
      <View
        style={styles.bars}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 1, max: total, now: step + 1 }}
      >
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.bar, i <= step ? styles.done : null]} />
        ))}
      </View>
      <Text variant="heading">{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  bars: { flexDirection: 'row', gap: spacing.xs },
  bar: { flex: 1, height: 6, borderRadius: radius.full, backgroundColor: colors.muted },
  done: { backgroundColor: colors.primary },
});
