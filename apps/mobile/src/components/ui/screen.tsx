import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';

import { Text } from './text';

export interface ScreenProps {
  children: ReactNode;
  /** Large heading at the top of the screen. */
  title?: string;
  /** false for screens that manage their own scrolling (e.g. a FlatList). */
  scroll?: boolean;
  /**
   * Safe-area edges to pad. Tab screens leave out 'bottom' because the tab bar already
   * handles it.
   */
  edges?: Edge[];
  /** Pull-to-refresh (scrolling screens only). */
  onRefresh?: () => void;
  refreshing?: boolean;
}

/** Every screen starts with this: safe area, grey background, padding and optional title. */
export function Screen({
  children,
  title,
  scroll = true,
  edges = ['top'],
  onRefresh,
  refreshing = false,
}: ScreenProps) {
  const body = (
    <>
      {title ? <Text variant="title">{title}</Text> : null}
      {children}
    </>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.primary]}
                tintColor={colors.primary}
              />
            ) : undefined
          }
        >
          {body}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill]}>{body}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md },
  fill: { flex: 1 },
});
