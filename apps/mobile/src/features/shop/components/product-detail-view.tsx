import { toBanglaDigits, type Product } from '@/contracts';
import { router } from 'expo-router';
import { PackageX } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import { priceText } from '../format';
import { useProduct } from '../hooks';

import { AddToCart } from './add-to-cart';
import { CartButton } from './cart-button';
import { ProductImage } from './product-image';
import { StockBadge } from './stock-badge';

/** One product: pictures, price, stock, what it is and the work it is for. */
export function ProductDetailView({ id }: { id: string }) {
  const product = useProduct(id);

  if (product.isPending) {
    return (
      <Screen scroll={false}>
        <BackButton fallback="/shop" />
        <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
      </Screen>
    );
  }
  if (product.isError) {
    const error = toApiError(product.error);
    return (
      <Screen scroll={false}>
        <BackButton fallback="/shop" />
        {error.status === 404 ? (
          <EmptyState
            icon={PackageX}
            title="এই পণ্যটি পাওয়া যায়নি"
            description="হয়তো এখন আর বিক্রি হচ্ছে না। শপে অন্য পণ্য দেখুন।"
          />
        ) : (
          <ErrorState
            message={error.message}
            onRetry={() => void product.refetch()}
            retrying={product.isRefetching}
          />
        )}
      </Screen>
    );
  }

  const { data } = product;
  return (
    <Screen
      edges={['top', 'bottom']}
      onRefresh={() => void product.refetch()}
      refreshing={product.isRefetching}
    >
      <View style={styles.top}>
        <BackButton fallback="/shop" />
        <CartButton />
      </View>
      <Gallery product={data} />
      <Card>
        <Text variant="title">{data.nameBn}</Text>
        <Text variant="title" color="primary">
          {priceText(data)}
        </Text>
        <StockBadge product={data} />
        {/* The key starts each product at a quantity of one. */}
        <AddToCart key={data.id} product={data} />
      </Card>
      {data.description ? (
        <Card>
          <Text variant="heading">বিবরণ</Text>
          <Text>{data.description}</Text>
        </Card>
      ) : null}
      {data.skills.length > 0 ? (
        <Card>
          <Text variant="heading">যে কাজে লাগে</Text>
          <View style={styles.skills}>
            {data.skills.map((skill) => (
              <Chip
                key={skill.id}
                label={skill.nameBn}
                icon={<SkillIcon name={skill.icon} size={16} color={colors.primary} />}
                onPress={() =>
                  router.push({ pathname: '/shop', params: { skill: String(skill.id) } })
                }
              />
            ))}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

/** The chosen picture large, the others as small buttons below it. */
function Gallery({ product }: { product: Product }) {
  const [selected, setSelected] = useState(0);
  const image = product.images[selected] ?? product.images[0];
  return (
    <View style={styles.gallery}>
      <View style={styles.main}>
        <ProductImage uri={image?.url} label={product.nameBn} />
      </View>
      {product.images.length > 1 ? (
        <View style={styles.thumbs}>
          {product.images.map((item, index) => (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={`ছবি ${toBanglaDigits(index + 1)}`}
              accessibilityState={{ selected: item === image }}
              onPress={() => setSelected(index)}
              style={[styles.thumb, item === image && styles.thumbSelected]}
            >
              <ProductImage uri={item.url} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gallery: { gap: spacing.sm },
  main: {
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  thumbs: { flexDirection: 'row', gap: spacing.sm },
  thumb: {
    width: 56,
    overflow: 'hidden',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
  },
  thumbSelected: { borderColor: colors.primary },
  skills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
