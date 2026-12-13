import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing, type ColorName } from '@/theme';

import { Text } from './text';

type BadgeTone = 'success' | 'action' | 'danger' | 'neutral';

const TONES: Record<BadgeTone, { background: ColorName; text: ColorName }> = {
  success: { background: 'primarySoft', text: 'primary' },
  action: { background: 'actionSoft', text: 'actionForeground' },
  danger: { background: 'dangerSoft', text: 'danger' },
  neutral: { background: 'muted', text: 'textMuted' },
};

/** Small status pill: অনলাইন, যাচাইকৃত, বকেয়া … */
export function Badge({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: ReactNode;
}) {
  const style = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors[style.background] }]}>
      {icon}
      <Text variant="caption" weight="semibold" color={style.text}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
});
