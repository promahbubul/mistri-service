import { COMMISSION_STATUSES, COMMISSION_STATUS_LABELS, type CommissionStatus } from '@/contracts';
import { ReceiptText } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/ui/back-button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';
import { images } from '@/theme/images';

import { useCommissionList } from '../hooks';

import { CommissionCard } from './commission-card';
import { DueSummary } from './due-summary';

const EMPTY: Record<CommissionStatus | 'ALL', { title: string; description: string }> = {
  ALL: {
    title: 'এখনো কোনো কমিশন নেই',
    description: 'গ্রাহক কাজ নিশ্চিত করলে সেই কাজের কমিশন এখানে দেখাবে।',
  },
  DUE: { title: 'কোনো বকেয়া নেই', description: 'সব কমিশন পরিশোধ করা আছে।' },
  PAID: {
    title: 'পরিশোধিত কমিশন নেই',
    description: 'আপনার পাঠানো টাকা অ্যাডমিন মিলিয়ে নিলে কমিশন এখানে আসবে।',
  },
  WAIVED: {
    title: 'মওকুফ করা কমিশন নেই',
    description: 'অ্যাডমিন কোনো কমিশন মওকুফ করলে এখানে দেখাবে।',
  },
};

/** "কমিশন ও বকেয়া": the due totals on top, then every commission, filtered by status. */
export function CommissionsView() {
  const [status, setStatus] = useState<CommissionStatus | undefined>(undefined);
  const list = useCommissionList(status);
  const commissions = list.data?.pages.flatMap((page) => page.data) ?? [];
  // The totals are the same for every filter; the unfiltered list keeps them while a filter loads.
  const all = useCommissionList(undefined);
  const meta = all.data?.pages[0]?.meta;
  const empty = EMPTY[status ?? 'ALL'];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={commissions}
        keyExtractor={(commission) => commission.id}
        renderItem={({ item }) => <CommissionCard commission={item} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <BackButton fallback="/dashboard" />
            <Text variant="title" accessibilityRole="header">
              কমিশন ও বকেয়া
            </Text>
            {meta ? <DueSummary meta={meta} /> : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabs}
              accessibilityRole="tablist"
            >
              <Chip
                label="সব"
                selected={status === undefined}
                onPress={() => setStatus(undefined)}
              />
              {COMMISSION_STATUSES.map((value) => (
                <Chip
                  key={value}
                  label={COMMISSION_STATUS_LABELS[value]}
                  selected={status === value}
                  onPress={() => setStatus(value)}
                />
              ))}
            </ScrollView>
          </View>
        }
        contentContainerStyle={styles.content}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={list.isRefetching && !list.isFetchingNextPage}
        onRefresh={() => {
          void list.refetch();
          if (status !== undefined) void all.refetch();
        }}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator
              style={styles.loading}
              color={colors.primary}
              accessibilityLabel="কমিশনের হিসাব আনা হচ্ছে"
            />
          ) : list.isError ? (
            <ErrorState
              message={toApiError(list.error).message}
              onRetry={() => void list.refetch()}
              retrying={list.isRefetching}
            />
          ) : (
            <EmptyState
              illustration={images.empty.earnings}
              icon={ReceiptText}
              title={empty.title}
              description={empty.description}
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
