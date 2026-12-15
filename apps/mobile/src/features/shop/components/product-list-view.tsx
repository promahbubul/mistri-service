import { useLocalSearchParams } from 'expo-router';
import { PackageSearch } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/ui/back-button';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import {
  FilterButton,
  SearchInput,
  SheetSection,
  SwitchRow,
} from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { useSession } from '@/lib/session';
import { colors, spacing } from '@/theme';
import { images } from '@/theme/images';

import { hasFilters, NO_FILTERS, SEARCH_MAX_LENGTH, type ProductFilters } from '../filters';
import { useProductList } from '../hooks';

import { MySkillShelves } from './my-skill-shelves';
import { ProductCard } from './product-card';

const toId = (value: string | undefined) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
};

/** "শপ": search and filters on top, products two in a row, the next page as it scrolls. */
export function ProductListView() {
  const params = useLocalSearchParams<{ skill?: string }>();
  const { role } = useSession();
  const [filters, setFilters] = useState<ProductFilters>({
    ...NO_FILTERS,
    skill: toId(params.skill),
  });
  const skills = useSkills();
  const list = useProductList(filters);
  const products = list.data?.pages.flatMap((page) => page.data) ?? [];
  const update = (change: Partial<ProductFilters>) => setFilters((f) => ({ ...f, ...change }));
  const [sheetOpen, setSheetOpen] = useState(false);

  const header = (
    <View style={styles.header}>
      <BackButton fallback="/" />
      <Text variant="title">শপ</Text>
      <View style={styles.toolbar}>
        <View style={styles.flex}>
          <SearchInput
            value={filters.q}
            placeholder="পণ্যের নাম, যেমন তার"
            maxLength={SEARCH_MAX_LENGTH}
            onSearch={(q) => update({ q })}
          />
        </View>
        <FilterButton count={filters.inStockOnly ? 1 : 0} onPress={() => setSheetOpen(true)} />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip
          label="সব বিভাগ"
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
                onPress={() => update({ inStockOnly: false })}
              />
            </View>
            <View style={styles.flex}>
              <Button title="ফলাফল দেখুন" fullWidth onPress={() => setSheetOpen(false)} />
            </View>
          </>
        }
      >
        <SheetSection title="স্টক">
          <SwitchRow
            label="শুধু স্টকে আছে"
            hint="শেষ হয়ে যাওয়া পণ্য লুকান"
            value={filters.inStockOnly}
            onChange={(inStockOnly) => update({ inStockOnly })}
          />
        </SheetSection>
      </BottomSheet>
      {role === 'WORKER' && !hasFilters(filters) ? (
        <MySkillShelves onSeeAll={(skill) => update({ skill })} />
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <FlatList
        data={products}
        numColumns={2}
        keyExtractor={(product) => product.id}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <ProductCard product={item} />
          </View>
        )}
        columnWrapperStyle={styles.row}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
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
              accessibilityLabel="পণ্য আনা হচ্ছে"
            />
          ) : list.isError ? (
            <ErrorState
              message={toApiError(list.error).message}
              onRetry={() => void list.refetch()}
              retrying={list.isRefetching}
            />
          ) : hasFilters(filters) ? (
            <EmptyState
              illustration={images.empty.results}
              icon={PackageSearch}
              title="এই খোঁজে কোনো পণ্য পাওয়া যায়নি"
              description="অন্য নামে খুঁজুন বা অন্য বিভাগ বেছে দেখুন।"
              actionLabel="সব ফিল্টার মুছুন"
              onAction={() => setFilters(NO_FILTERS)}
            />
          ) : (
            <EmptyState
              illustration={images.empty.orders}
              icon={PackageSearch}
              title="শপে এখনো কোনো পণ্য নেই"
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
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.sm },
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chips: { flexDirection: 'row', gap: spacing.sm },
  row: { justifyContent: 'space-between' },
  // Not flex: 1, so a last product without a neighbour keeps its size.
  cell: { width: '48.5%' },
  loading: { paddingVertical: spacing.xl },
});
