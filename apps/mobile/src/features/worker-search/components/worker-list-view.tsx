import { WORKER_SORTS, type WorkerSort } from '@/contracts';
import { useLocalSearchParams } from 'expo-router';
import { SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/ui/back-button';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FilterButton, OptionRow, SheetSection, SwitchRow } from '@/components/ui/filter-controls';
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
  const params = useLocalSearchParams<{ skill?: string; area?: string; group?: string }>();
  const [filters, setFilters] = useState<WorkerFilters>({
    skill: toId(params.skill),
    group: params.group === 'ENGINEER' ? 'ENGINEER' : undefined,
    area: toId(params.area),
    onlineOnly: false,
    sort: 'rating',
  });
  const skills = useSkills();
  const areas = useAreas();
  const list = useWorkerList(filters);
  const workers = list.data?.pages.flatMap((page) => page.data) ?? [];
  const update = (change: Partial<WorkerFilters>) => setFilters((f) => ({ ...f, ...change }));
  const [sheetOpen, setSheetOpen] = useState(false);
  const extraFilters = (filters.onlineOnly ? 1 : 0) + (filters.sort === 'rating' ? 0 : 1);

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
          selected={filters.skill === undefined && filters.group === undefined}
          onPress={() => update({ skill: undefined, group: undefined })}
        />
        {(skills.data ?? []).some((skill) => skill.group === 'ENGINEER') ? (
          <Chip
            label="সব ইঞ্জিনিয়ার"
            selected={filters.skill === undefined && filters.group === 'ENGINEER'}
            onPress={() => update({ skill: undefined, group: 'ENGINEER' })}
          />
        ) : null}
        {(skills.data ?? []).map((skill) => (
          <Chip
            key={skill.id}
            label={skill.nameBn}
            selected={filters.skill === skill.id}
            onPress={() => update({ skill: skill.id, group: undefined })}
          />
        ))}
      </ScrollView>
      <View style={styles.toolbar}>
        <FilterButton count={extraFilters} onPress={() => setSheetOpen(true)} />
        <Text variant="caption" color="textMuted" style={styles.flex}>
          সাজানো: {SORT_LABELS[filters.sort]}
          {filters.onlineOnly ? ' · শুধু অনলাইন' : ''}
        </Text>
      </View>
      <BottomSheet
        visible={sheetOpen}
        title="ফিল্টার"
        onClose={() => setSheetOpen(false)}
        footer={
          <>
            <View style={styles.flex}>
              <Button
                title="সব মুছুন"
                variant="outline"
                fullWidth
                onPress={() => update({ onlineOnly: false, sort: 'rating' })}
              />
            </View>
            <View style={styles.flex}>
              <Button title="ফলাফল দেখুন" fullWidth onPress={() => setSheetOpen(false)} />
            </View>
          </>
        }
      >
        <SheetSection title="সাজান">
          {WORKER_SORTS.map((sort) => (
            <OptionRow
              key={sort}
              label={SORT_LABELS[sort]}
              selected={filters.sort === sort}
              onPress={() => update({ sort })}
            />
          ))}
        </SheetSection>
        <SheetSection title="অবস্থা">
          <SwitchRow
            label="শুধু অনলাইন"
            hint="এখন কাজ নিতে প্রস্তুত মিস্ত্রী"
            value={filters.onlineOnly ?? false}
            onChange={(onlineOnly) => update({ onlineOnly })}
          />
        </SheetSection>
      </BottomSheet>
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
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  loading: { paddingVertical: spacing.xl },
});
