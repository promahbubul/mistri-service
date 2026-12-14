import { WORKER_SORTS, type WorkerSort } from '@/contracts';
import { useLocalSearchParams } from 'expo-router';
import { SearchX } from 'lucide-react-native';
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

import type { WorkerFilters } from '../api';
import { useAreas, useSkills, useWorkerList } from '../hooks';

import { AreaPicker } from './area-picker';
import { WorkerCard } from './worker-card';

const SORT_LABELS: Record<WorkerSort, string> = {
  rating: 'সেরা রেটিং',
  jobs: 'বেশি কাজ',
  experience: 'বেশি অভিজ্ঞ',
};

const toId = (value: string | undefined) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
};

/** "মিস্ত্রী খুঁজুন": filters on top, the list below, the next page as it scrolls. */
export function WorkerListView() {
  const params = useLocalSearchParams<{ skill?: string; area?: string }>();
  const [filters, setFilters] = useState<WorkerFilters>({
    skill: toId(params.skill),
    area: toId(params.area),
    onlineOnly: false,
    sort: 'rating',
  });
  const skills = useSkills();
  const areas = useAreas();
  const list = useWorkerList(filters);
  const workers = list.data?.pages.flatMap((page) => page.data) ?? [];
  const update = (change: Partial<WorkerFilters>) => setFilters((f) => ({ ...f, ...change }));

  const header = (
    <View style={styles.filters}>
      <BackButton fallback="/home" />
      <Text variant="title">মিস্ত্রী খুঁজুন</Text>
      <AreaPicker
        areas={areas.data ?? []}
        value={filters.area}
        onChange={(area) => update({ area })}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip
          label="সব কাজ"
          selected={filters.skill === undefined}
          onPress={() => update({ skill: undefined })}
        />
        {(skills.data ?? []).map((skill) => (
          <Chip
            key={skill.id}
            label={skill.nameBn}
            selected={filters.skill === skill.id}
            onPress={() => update({ skill: skill.id })}
          />
        ))}
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip
          label="শুধু অনলাইন"
          selected={filters.onlineOnly}
          onPress={() => update({ onlineOnly: !filters.onlineOnly })}
        />
        {WORKER_SORTS.map((sort) => (
          <Chip
            key={sort}
            label={SORT_LABELS[sort]}
            selected={filters.sort === sort}
            onPress={() => update({ sort })}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <FlatList
        data={workers}
        keyExtractor={(worker) => worker.id}
        renderItem={({ item }) => <WorkerCard worker={item} />}
        ListHeaderComponent={header}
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
              accessibilityLabel="খোঁজা হচ্ছে"
            />
          ) : list.isError ? (
            <ErrorState
              message={toApiError(list.error).message}
              onRetry={() => void list.refetch()}
            />
          ) : (
            <EmptyState
              illustration={images.empty.results}
              icon={SearchX}
              title="এই খোঁজে কোনো মিস্ত্রী পাওয়া যায়নি"
              description="অন্য এলাকা বা বিভাগ বেছে দেখুন, অথবা 'শুধু অনলাইন' বন্ধ করুন।"
              actionLabel="সব ফিল্টার মুছুন"
              onAction={() => setFilters({ onlineOnly: false, sort: 'rating' })}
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
  filters: { gap: spacing.sm, marginBottom: spacing.sm },
  chips: { gap: spacing.sm },
  loading: { paddingVertical: spacing.xl },
});
