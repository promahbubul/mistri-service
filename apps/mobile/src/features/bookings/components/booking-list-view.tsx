import type { BookingScope, BookingSummary } from '@/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { useBookingList } from '../hooks';

import { BookingCard } from './booking-card';

const SCOPE_LABELS: Record<BookingScope, string> = { active: 'চলমান', past: 'আগের' };

export interface BookingListEmpty {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * "চলমান" / "আগের" bookings, the next page as it scrolls. The customer's "আমার বুকিং" and the
 * worker's "আমার কাজ" are the same list; the api returns the caller's own.
 */
export function BookingListView({
  title,
  empty,
  personOf,
}: {
  title: string;
  empty: Record<BookingScope, BookingListEmpty>;
  /** The name shown on each card, e.g. the assigned worker. */
  personOf?: (booking: BookingSummary) => string | null;
}) {
  // In the route, so the worker's menu can open "কাজের ইতিহাস" straight away.
  const params = useLocalSearchParams<{ scope?: string }>();
  const scope: BookingScope = params.scope === 'past' ? 'past' : 'active';
  const list = useBookingList(scope);
  const bookings = list.data?.pages.flatMap((page) => page.data) ?? [];
  const emptyState = empty[scope];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={bookings}
        keyExtractor={(booking) => booking.id}
        renderItem={({ item }) => <BookingCard booking={item} person={personOf?.(item)} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="title">{title}</Text>
            <View style={styles.tabs} accessibilityRole="tablist">
              {(['active', 'past'] as const).map((value) => (
                <Chip
                  key={value}
                  label={SCOPE_LABELS[value]}
                  selected={scope === value}
                  onPress={() => router.setParams({ scope: value })}
                />
              ))}
            </View>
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
              accessibilityLabel="বুকিং আনা হচ্ছে"
            />
          ) : list.isError ? (
            <ErrorState
              message={toApiError(list.error).message}
              onRetry={() => void list.refetch()}
              retrying={list.isRefetching}
            />
          ) : (
            <EmptyState
              icon={emptyState.icon}
              title={emptyState.title}
              description={emptyState.description}
              actionLabel={emptyState.actionLabel}
              onAction={emptyState.onAction}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.sm },
  header: { gap: spacing.md, marginBottom: spacing.xs },
  tabs: { flexDirection: 'row', gap: spacing.sm },
  loading: { paddingVertical: spacing.xl },
});
