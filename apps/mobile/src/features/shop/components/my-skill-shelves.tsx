import type { Skill } from '@mistri/shared';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useMyWorkerProfile } from '@/features/worker-dashboard/hooks';
import { spacing } from '@/theme';

import { NO_FILTERS } from '../filters';
import { useProductList } from '../hooks';

import { ProductCard } from './product-card';

const PER_SHELF = 4;

/**
 * A worker's shop starts with the products of their own skills (decision 0006 §3), above the full
 * list. Only an extra: when something fails, the full list is enough.
 */
export function MySkillShelves({ onSeeAll }: { onSeeAll: (skillId: number) => void }) {
  const skills = useMyWorkerProfile().data?.skills ?? [];
  if (skills.length === 0) return null;
  return (
    <View style={styles.shelves}>
      {skills.map((skill) => (
        <Shelf key={skill.id} skill={skill} onSeeAll={() => onSeeAll(skill.id)} />
      ))}
      <Text variant="heading" accessibilityRole="header">
        সব পণ্য
      </Text>
    </View>
  );
}

/** Nothing at all until there are products to show. */
function Shelf({ skill, onSeeAll }: { skill: Skill; onSeeAll: () => void }) {
  const list = useProductList({ ...NO_FILTERS, skill: skill.id }, PER_SHELF);
  const products = list.data?.pages[0]?.data ?? [];
  if (products.length === 0) return null;
  return (
    <View>
      <View style={styles.head}>
        <Text variant="heading" accessibilityRole="header" style={styles.title}>
          আপনার কাজের জন্য: {skill.nameBn}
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
  shelves: { gap: spacing.md },
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
  row: { gap: spacing.sm },
  item: { width: 150 },
});
