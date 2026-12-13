import type { Product } from '@mistri/shared';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

import { priceText, stockLevel, stockText } from '../format';

import { ProductImage } from './product-image';
import { StockBadge } from './stock-badge';

/** One product in a list; fills its parent's width. Stock is only mentioned when low or gone. */
export function ProductCard({ product }: { product: Product }) {
  const inStock = stockLevel(product.stock) === 'IN';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        product.nameBn,
        priceText(product),
        ...(inStock ? [] : [stockText(product)]),
      ].join(', ')}
      onPress={() => router.push({ pathname: '/shop/[id]', params: { id: product.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <ProductImage uri={product.images[0]?.url} />
      <View style={styles.body}>
        <Text variant="label" numberOfLines={2}>
          {product.nameBn}
        </Text>
        <View style={styles.bottom}>
          <Text variant="label" weight="semibold" color="primary">
            {priceText(product)}
          </Text>
          {inStock ? null : <StockBadge product={product} />}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  body: { flexGrow: 1, gap: spacing.xs, padding: spacing.sm },
  bottom: { marginTop: 'auto', gap: spacing.xs },
  pressed: { opacity: 0.8 },
});
