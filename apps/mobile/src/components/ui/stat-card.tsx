import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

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
}

/** A number on the dashboard: নতুন বুকিং, সম্পন্ন কাজ, মোট আয়, কমিশন বকেয়া. */
export function StatCard({ label, value, icon, tone = 'primary' }: StatCardProps) {
  const style = TONES[tone];
  return (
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
}

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 140, gap: spacing.xs },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
});
