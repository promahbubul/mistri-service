import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme';

import { NO_FILTERS } from '../filters';
import { useProductList } from '../hooks';

import { ProductCard } from './product-card';

const PER_SHELF = 4;

/** A few products of one skill. Only an extra: nothing at all until there are some to show. */
export function ProductShelf({
  title,
  skillId,
  inStockOnly = false,
  onSeeAll,
}: {
  title: string;
  skillId: number;
  inStockOnly?: boolean;
  onSeeAll: () => void;
}) {
  const list = useProductList({ ...NO_FILTERS, skill: skillId, inStockOnly }, PER_SHELF);
  const products = list.data?.pages[0]?.data ?? [];
  if (products.length === 0) return null;
  return (
    <View>
      <View style={styles.head}>
        <Text variant="heading" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {list.hasNextPage ? <Button title="আরও দেখুন" variant="ghost" onPress={onSeeAll} /> : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {products.map((product) => (
          <View key={product.id} style={styles.item}>
            <ProductCard product={product} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
  row: { gap: spacing.sm },
  item: { width: 150 },
});
