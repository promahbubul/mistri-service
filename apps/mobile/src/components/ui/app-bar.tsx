import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';

import { BackButton } from './back-button';
import { Text } from './text';

export interface AppBarProps {
  /** Where "ফিরে যান" goes when the screen was opened directly. */
  fallback: Href;
  title?: string;
  /** Shown at the end of the bar, e.g. a status badge. */
  right?: ReactNode;
}

/** The top bar of an inner screen: back arrow and title in one row. */
export function AppBar({ fallback, title, right }: AppBarProps) {
  return (
    <View style={styles.bar}>
      <BackButton fallback={fallback} />
      <Text
        variant="heading"
        weight="bold"
        accessibilityRole="header"
        numberOfLines={1}
        style={styles.title}
      >
        {title ?? ''}
      </Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 48 },
  title: { flex: 1 },
});
