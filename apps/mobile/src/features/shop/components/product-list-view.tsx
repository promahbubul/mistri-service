import { useLocalSearchParams } from 'expo-router';
import { PackageSearch, Search } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TextField } from '@/components/form/text-field';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { useSession } from '@/lib/session';
import { colors, spacing } from '@/theme';

import { hasFilters, NO_FILTERS, SEARCH_MAX_LENGTH, type ProductFilters } from '../filters';
import { useProductList } from '../hooks';

import { CartButton } from './cart-button';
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

  const header = (
    <View style={styles.header}>
      <View style={styles.top}>
        <BackButton fallback="/" />
        <CartButton />
      </View>
      <Text variant="title">শপ</Text>
      {/* A new key empties the box when the filters are cleared. */}
      <SearchBox key={filters.q ?? ''} value={filters.q} onSearch={(q) => update({ q })} />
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
      <View style={styles.chips}>
        <Chip
          label="শুধু স্টকে আছে"
          selected={filters.inStockOnly}
          onPress={() => update({ inStockOnly: !filters.inStockOnly })}
        />
      </View>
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
              icon={PackageSearch}
              title="এই খোঁজে কোনো পণ্য পাওয়া যায়নি"
              description="অন্য নামে খুঁজুন বা অন্য বিভাগ বেছে দেখুন।"
              actionLabel="সব ফিল্টার মুছুন"
              onAction={() => setFilters(NO_FILTERS)}
            />
          ) : (
            <EmptyState icon={PackageSearch} title="শপে এখনো কোনো পণ্য নেই" />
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

/** Searches on the button or the keyboard's search key, not on every letter. */
function SearchBox({
  value,
  onSearch,
}: {
  value: string | undefined;
  onSearch: (q: string | undefined) => void;
}) {
  const [text, setText] = useState(value ?? '');
  const search = () => onSearch(text.trim() || undefined);
  return (
    <View style={styles.search}>
      <View style={styles.flex}>
        <TextField
          label="পণ্যের নাম"
          placeholder="যেমন: তার"
          value={text}
          onChangeText={setText}
          maxLength={SEARCH_MAX_LENGTH}
          returnKeyType="search"
          onSubmitEditing={search}
        />
      </View>
      <View style={styles.searchButton}>
        <Button
          title="খুঁজুন"
          icon={<Search size={18} color={colors.primaryForeground} />}
          onPress={search}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.sm },
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  search: { flexDirection: 'row', gap: spacing.sm },
  searchButton: { justifyContent: 'flex-end' },
  chips: { flexDirection: 'row', gap: spacing.sm },
  row: { justifyContent: 'space-between' },
  // Not flex: 1, so a last product without a neighbour keeps its size.
  cell: { width: '48.5%' },
  loading: { paddingVertical: spacing.xl },
});
