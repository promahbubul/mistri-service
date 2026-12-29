import type { AdminProduct } from '@/contracts';
import { router } from 'expo-router';
import { Package, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AdminFilterSheet, AdminList, AdminRow } from '@/components/admin-list';
import { Button } from '@/components/ui/button';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { useStores } from '@/features/admin-stores/hooks';
import { ProductImage } from '@/features/shop/components/product-image';
import { SEARCH_MAX_LENGTH } from '@/features/shop/filters';
import { priceText, stockText } from '@/features/shop/format';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import type { AdminProductFilter } from '../api';
import { useAdminProducts, useUpdateProduct } from '../hooks';

const ACTIVE_CHOICES = [
  [true, 'চালু'],
  [false, 'বন্ধ'],
] as const;
const STOCK_CHOICES = [
  [true, 'স্টকে আছে'],
  [false, 'স্টক শেষ'],
] as const;

const NO_FILTER: AdminProductFilter = {
  q: undefined,
  skill: undefined,
  isActive: undefined,
  inStock: undefined,
  storeId: undefined,
};

/** The shop's products for the admin, switched-off ones included. */
export function AdminProductListView() {
  const [filter, setFilter] = useState<AdminProductFilter>(NO_FILTER);
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAdminProducts(filter);
  const skills = useSkills();
  const stores = useStores();
  const change = (next: Partial<AdminProductFilter>) =>
    setFilter((current) => ({ ...current, ...next }));
  const filterCount = [filter.skill, filter.isActive, filter.inStock, filter.storeId].filter(
    (value) => value !== undefined,
  ).length;
  const storeName = stores.data?.find((store) => store.id === filter.storeId)?.nameBn;
  const skillName = skills.data?.find((skill) => skill.id === filter.skill)?.nameBn;
  const label = (choices: typeof ACTIVE_CHOICES | typeof STOCK_CHOICES, value?: boolean) =>
    choices.find(([choice]) => choice === value)?.[1];

  return (
    <AdminList
      title="পণ্য"
      back="/admin-more"
      list={list}
      keyOf={(product) => product.id}
      renderItem={(product) => <ProductRow product={product} />}
      search={{
        value: filter.q,
        onSearch: (q) => change({ q: q?.trim() || undefined }),
        placeholder: 'পণ্যের নাম, যেমন তার',
        maxLength: SEARCH_MAX_LENGTH,
      }}
      filter={{ count: filterCount, onOpen: () => setSheetOpen(true) }}
      summary={
        filterCount > 0
          ? [
              label(ACTIVE_CHOICES, filter.isActive),
              label(STOCK_CHOICES, filter.inStock),
              skillName,
              storeName,
            ]
              .filter(Boolean)
              .join(' · ')
          : undefined
      }
      onClear={() => setFilter(NO_FILTER)}
      filtered={filterCount > 0 || filter.q !== undefined}
      empty={{
        icon: Package,
        title: 'এখনো কোনো পণ্য নেই',
        description: '"নতুন পণ্য" চেপে শপে প্রথম পণ্যটা যোগ করুন।',
      }}
      overlay={
        <AdminFilterSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onReset={() =>
            change({
              skill: undefined,
              isActive: undefined,
              inStock: undefined,
              storeId: undefined,
            })
          }
          active={filterCount > 0}
        >
          <SheetSection title="শপে">
            <OptionRow
              label="সব"
              selected={filter.isActive === undefined}
              onPress={() => change({ isActive: undefined })}
            />
            {ACTIVE_CHOICES.map(([value, text]) => (
              <OptionRow
                key={text}
                label={text}
                selected={filter.isActive === value}
                onPress={() => change({ isActive: value })}
              />
            ))}
          </SheetSection>
          <SheetSection title="স্টক">
            <OptionRow
              label="সব"
              selected={filter.inStock === undefined}
              onPress={() => change({ inStock: undefined })}
            />
            {STOCK_CHOICES.map(([value, text]) => (
              <OptionRow
                key={text}
                label={text}
                selected={filter.inStock === value}
                onPress={() => change({ inStock: value })}
              />
            ))}
          </SheetSection>
          {stores.data && stores.data.length > 1 ? (
            <SheetSection title="দোকান">
              <OptionRow
                label="সব"
                selected={filter.storeId === undefined}
                onPress={() => change({ storeId: undefined })}
              />
              {stores.data.map((store) => (
                <OptionRow
                  key={store.id}
                  label={store.nameBn}
                  selected={filter.storeId === store.id}
                  onPress={() => change({ storeId: store.id })}
                />
              ))}
            </SheetSection>
          ) : null}
          {skills.data ? (
            <SheetSection title="বিভাগ">
              <OptionRow
                label="সব"
                selected={filter.skill === undefined}
                onPress={() => change({ skill: undefined })}
              />
              {skills.data.map((skill) => (
                <OptionRow
                  key={skill.id}
                  label={skill.nameBn}
                  selected={filter.skill === skill.id}
                  onPress={() => change({ skill: skill.id })}
                />
              ))}
            </SheetSection>
          ) : null}
        </AdminFilterSheet>
      }
    >
      <Button
        title="নতুন পণ্য"
        icon={<Plus size={18} color={colors.primaryForeground} />}
        onPress={() => router.push({ pathname: '/admin-product/[id]', params: { id: 'new' } })}
      />
    </AdminList>
  );
}

function ProductRow({ product }: { product: AdminProduct }) {
  const update = useUpdateProduct();
  const error = update.isError ? toApiError(update.error).message : null;
  return (
    <AdminRow
      accessibilityLabel={`${product.nameBn}, বদলান`}
      onPress={() => router.push({ pathname: '/admin-product/[id]', params: { id: product.id } })}
    >
      <View style={styles.row}>
        <View style={[styles.image, !product.isActive && styles.off]}>
          <ProductImage uri={product.images[0]?.url} label={product.nameBn} />
        </View>
        <View style={styles.text}>
          <Text variant="label" weight="semibold" numberOfLines={2}>
            {product.nameBn}
          </Text>
          <Text variant="caption" color="primary" weight="semibold">
            {priceText(product)}
          </Text>
          <Text variant="caption" color={product.stock === 0 ? 'danger' : 'textMuted'}>
            {stockText(product)}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {product.store.nameBn}
          </Text>
        </View>
        <View style={styles.toggle}>
          <Switch
            value={product.isActive}
            disabled={update.isPending}
            onValueChange={(isActive) => update.mutate({ id: product.id, body: { isActive } })}
            accessibilityLabel={`${product.nameBn} শপে দেখাবে`}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.card}
          />
          <Text variant="caption" color="textMuted">
            {product.isActive ? 'চালু' : 'বন্ধ'}
          </Text>
        </View>
      </View>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </AdminRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  image: { width: 64, height: 64, borderRadius: radius.md, overflow: 'hidden' },
  off: { opacity: 0.5 },
  text: { flex: 1, gap: 2 },
  toggle: { alignItems: 'center', gap: 2 },
});
