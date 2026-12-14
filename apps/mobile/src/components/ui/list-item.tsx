import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, MIN_TOUCH_SIZE, spacing } from '@/theme';

import { Text } from './text';

export interface ListItemProps {
  title: string;
  subtitle?: string;
  /** Shown on the left, usually a lucide icon. */
  icon?: ReactNode;
  /** Shown on the right instead of the arrow, e.g. a Badge. */
  trailing?: ReactNode;
  onPress?: () => void;
}

/** One row of a menu or list ("আমার মেনু"). Shows an arrow when it can be pressed. */
export function ListItem({ title, subtitle, icon, trailing, onPress }: ListItemProps) {
  const content = (
    <>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <View style={styles.text}>
        <Text variant="label">{title}</Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ?? (onPress ? <ChevronRight size={18} color={colors.textMuted} /> : null)}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH_SIZE + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  icon: { minWidth: 24, alignItems: 'center' },
  text: { flex: 1 },
  pressed: { opacity: 0.6 },
});
