import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, spacing, type ColorName } from '@/theme';

import { Card } from './card';
import { Text } from './text';

type StatTone = 'primary' | 'action' | 'danger';

const TONES: Record<StatTone, { soft: ColorName; strong: ColorName }> = {
  primary: { soft: 'primarySoft', strong: 'primary' },
  action: { soft: 'actionSoft', strong: 'action' },
  danger: { soft: 'dangerSoft', strong: 'danger' },
};

export interface StatCardProps {
  label: string;
  /** Already formatted for display: toBanglaDigits(n) or formatTaka(poisha) from @mistri/shared. */
  value: string;
  icon: ReactNode;
  /** `danger` for dues (কমিশন বকেয়া), `primary` otherwise. */
  tone?: StatTone;
  /** Opens the screen behind the number. */
  onPress?: () => void;
}

/** A number on the dashboard: নতুন বুকিং, সম্পন্ন কাজ, মোট আয়, কমিশন বকেয়া. */
export function StatCard({ label, value, icon, tone = 'primary', onPress }: StatCardProps) {
  const style = TONES[tone];
  const card = (
    <Card style={styles.card}>
      <View style={[styles.icon, { backgroundColor: colors[style.soft] }]}>{icon}</View>
      <Text variant="title" color={tone === 'danger' ? 'danger' : 'text'}>
        {value}
      </Text>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
    </Card>
  );

  // Same wrapper either way, so cards side by side stay equally wide.
  if (!onPress) return <View style={styles.wrapper}>{card}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => [styles.wrapper, pressed && styles.pressed]}
    >
      {card}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, minWidth: 140 },
  pressed: { opacity: 0.8 },
  card: { flex: 1, gap: spacing.xs },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
});
