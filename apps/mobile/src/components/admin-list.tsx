import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactElement, ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/ui/back-button';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FilterButton, SearchInput } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

interface Page<T> {
  data: T[];
}

export interface AdminListProps<T> {
  title: string;
  /** Shown on a screen opened from "আরও"; tabs have none. */
  back?: Href;
  list: UseInfiniteQueryResult<InfiniteData<Page<T>>>;
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactElement;
  search?: {
    value: string | undefined;
    onSearch: (typed: string | undefined) => void;
    placeholder: string;
    maxLength?: number;
  };
  /** How many filters are on, and opening the sheet that holds them. */
  filter?: { count: number; onOpen: () => void };
  /** The filters in words under the toolbar, e.g. "অপেক্ষমাণ · আজ". */
  summary?: string;
  /** Clears every filter and the search; offered when the list is filtered. */
  onClear?: () => void;
  filtered: boolean;
  empty: { icon: LucideIcon; title: string; description: string };
  /** Under the toolbar, e.g. status tabs. */
  children?: ReactNode;
  /** The filter sheet or other modals of the screen. */
  overlay?: ReactNode;
}

/**
 * One admin list on the phone: title, search and filter, then the rows, the next page as it
 * scrolls. Loading, empty and error states are the same everywhere.
 */
export function AdminList<T>({
  title,
  back,
  list,
  keyOf,
  renderItem,
  search,
  filter,
  summary,
  onClear,
  filtered,
  empty,
  children,
  overlay,
}: AdminListProps<T>) {
  const items = list.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={items}
        keyExtractor={keyOf}
        renderItem={({ item }) => renderItem(item)}
        ListHeaderComponent={
          <View style={styles.header}>
            {back ? <BackButton fallback={back} /> : null}
            <Text variant="title">{title}</Text>
            {search || filter ? (
              <View style={styles.toolbar}>
                {search ? (
                  <View style={styles.flex}>
                    <SearchInput {...search} />
                  </View>
                ) : null}
                {filter ? <FilterButton count={filter.count} onPress={filter.onOpen} /> : null}
              </View>
            ) : null}
            {children}
            {summary ? (
              <View style={styles.summary}>
                <Text variant="caption" color="textMuted" style={styles.flex}>
                  {summary}
                </Text>
                {onClear ? (
                  <Pressable accessibilityRole="button" hitSlop={8} onPress={onClear}>
                    <Text variant="caption" color="primary" weight="semibold">
                      মুছুন
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        contentContainerStyle={styles.content}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={list.isRefetching && !list.isFetchingNextPage}
        onRefresh={() => void list.refetch()}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator
              style={styles.loading}
              color={colors.primary}
              accessibilityLabel="তালিকা আনা হচ্ছে"
            />
          ) : list.isError ? (
            <ErrorState
              message={toApiError(list.error).message}
              onRetry={() => void list.refetch()}
              retrying={list.isRefetching}
            />
          ) : (
            <EmptyState
              icon={empty.icon}
              title={filtered ? 'এই ফিল্টারে কিছু নেই' : empty.title}
              description={filtered ? 'ফিল্টার বদলে বা মুছে দেখুন।' : empty.description}
              actionLabel={filtered && onClear ? 'সব ফিল্টার মুছুন' : undefined}
              onAction={filtered ? onClear : undefined}
            />
          )
        }
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary} accessibilityLabel="আরও আনা হচ্ছে" />
          ) : list.isFetchNextPageError ? (
            <ErrorState onRetry={() => void list.fetchNextPage()} />
          ) : undefined
        }
      />
      {overlay}
    </SafeAreaView>
  );
}

/** A row of an admin list: a card that opens the item. */
export function AdminRow({
  onPress,
  accessibilityLabel,
  children,
}: {
  onPress?: () => void;
  /** Read out for a row that opens something. */
  accessibilityLabel?: string;
  children: ReactNode;
}) {
  if (!onPress) {
    // Not one accessible element: its buttons must stay reachable on their own.
    return <View style={styles.row}>{children}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

/** The filters of an admin list; changes apply at once, "দেখুন" only closes it. */
export function AdminFilterSheet({
  visible,
  onClose,
  onReset,
  active,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  onReset: () => void;
  /** Whether any filter is on, so "মুছুন" has something to do. */
  active: boolean;
  children: ReactNode;
}) {
  return (
    <BottomSheet
      visible={visible}
      title="ফিল্টার"
      onClose={onClose}
      footer={
        <>
          <View style={styles.flex}>
            <Button title="মুছুন" variant="outline" fullWidth disabled={!active} onPress={onReset} />
          </View>
          <View style={styles.flex}>
            <Button title="দেখুন" fullWidth onPress={onClose} />
          </View>
        </>
      }
    >
      {children}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.sm },
  header: { gap: spacing.md, marginBottom: spacing.xs },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  loading: { paddingVertical: spacing.xl },
  row: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  pressed: { opacity: 0.85 },
});
