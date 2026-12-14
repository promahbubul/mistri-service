import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { ErrorState } from './error-state';

/**
 * A full-screen list that loads the next page as it scrolls, with its loading, error and empty
 * states. The header stays in every state, so filters can always be changed back.
 */
export function PagedList<T extends { id: string }>({
  list,
  renderItem,
  header,
  empty,
  loadingLabel,
}: {
  list: UseInfiniteQueryResult<InfiniteData<{ data: T[] }>>;
  renderItem: (item: T) => ReactElement;
  header: ReactElement;
  empty: ReactElement;
  loadingLabel: string;
}) {
  const items = list.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => renderItem(item)}
        ListHeaderComponent={<View style={styles.header}>{header}</View>}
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
              accessibilityLabel={loadingLabel}
            />
          ) : list.isError ? (
            <ErrorState
              message={toApiError(list.error).message}
              onRetry={() => void list.refetch()}
              retrying={list.isRefetching}
            />
          ) : (
            empty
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.sm },
  header: { gap: spacing.md, marginBottom: spacing.xs },
  loading: { paddingVertical: spacing.xl },
});
