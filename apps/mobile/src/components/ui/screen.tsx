import type { ReactNode } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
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
  /** White background without cards, for simple form screens such as login and register. */
  plain?: boolean;
}

/**
 * Every screen starts with this: safe area, grey background, padding and optional title. The
 * keyboard pushes the content up instead of covering the field being typed in (Android draws
 * edge to edge, so the window itself no longer shrinks for the keyboard).
 */
export function Screen({
  children,
  title,
  scroll = true,
  edges = ['top'],
  onRefresh,
  refreshing = false,
  plain = false,
}: ScreenProps) {
  const body = (
    <>
      {title ? <Text variant="title">{title}</Text> : null}
      {children}
    </>
  );

  return (
    <SafeAreaView style={[styles.safeArea, plain && styles.plain]} edges={edges}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.content, plain && styles.grow]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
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
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md },
  fill: { flex: 1 },
  plain: { backgroundColor: colors.card },
  // Lets a footer sit at the bottom with marginTop: 'auto'.
  grow: { flexGrow: 1 },
});
