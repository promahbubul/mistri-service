import { formatTaka } from '@/contracts';
import { router } from 'expo-router';
import { ShoppingCart, Trash2 } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';

import { cartTotals, hasUnavailable, isShort, type CartLine } from '../cart';
import { useCart, useCartReady } from '../cart-store';
import { priceText, stockText } from '../format';
import { useCartLines } from '../hooks';

import { ProductImage } from './product-image';
import { QuantityInput } from './quantity-input';

export function EmptyCart() {
  return (
    <EmptyState
      icon={ShoppingCart}
      title="কার্টে কিছু নেই"
      description="শপ থেকে পণ্য বেছে কার্টে রাখুন।"
      actionLabel="শপে যান"
      onAction={() => router.dismissTo('/shop')}
    />
  );
}

export function CartLoading() {
  return (
    <ActivityIndicator
      style={styles.loading}
      color={colors.primary}
      accessibilityLabel="কার্ট আনা হচ্ছে"
    />
  );
}

/** What is in the cart, with today's prices. */
export function CartView() {
  const ready = useCartReady();
  const count = useCart((state) => state.items.length);
  const { lines, error, isRefetching, refetch } = useCartLines();

  return (
    <Screen
      edges={['top', 'bottom']}
      onRefresh={count > 0 ? refetch : undefined}
      refreshing={lines !== undefined && isRefetching}
    >
      <BackButton fallback="/shop" />
      <Text variant="title" accessibilityRole="header">
        কার্ট
      </Text>
      {!ready ? (
        <CartLoading />
      ) : count === 0 ? (
        <EmptyCart />
      ) : error ? (
        <ErrorState message={toApiError(error).message} onRetry={refetch} retrying={isRefetching} />
      ) : lines ? (
        <Lines lines={lines} />
      ) : (
        <CartLoading />
      )}
    </Screen>
  );
}

function Lines({ lines }: { lines: CartLine[] }) {
  const { subtotal } = cartTotals(lines, 'PICKUP', 0);
  const blocked = hasUnavailable(lines);
  return (
    <>
      {lines.map((line) => (
        <CartRow key={line.item.productId} line={line} />
      ))}
      <Card>
        <View style={styles.between}>
          <Text weight="semibold">পণ্যের দাম</Text>
          <Text variant="title" accessibilityLiveRegion="polite">
            {formatTaka(subtotal)}
          </Text>
        </View>
        <Text variant="caption" color="textMuted">
          বাসায় পৌঁছে নিলে ডেলিভারি চার্জ পরের ধাপে যোগ হবে।
        </Text>
        {blocked ? (
          <Text variant="label" color="danger" accessibilityRole="alert">
            যে পণ্য এখন বিক্রি হচ্ছে না, সেটা বাদ দিলে অর্ডার দিতে পারবেন।
          </Text>
        ) : null}
        <Button
          title="অর্ডার করতে এগোন"
          variant="action"
          fullWidth
          disabled={blocked}
          onPress={() => router.push('/shop/checkout')}
        />
        <Button
          title="আরও পণ্য দেখুন"
          variant="ghost"
          fullWidth
          onPress={() => router.dismissTo('/shop')}
        />
      </Card>
    </>
  );
}

function CartRow({ line }: { line: CartLine }) {
  const { item, product } = line;
  const setQuantity = useCart((state) => state.setQuantity);
  const remove = useCart((state) => state.remove);
  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.image}>
          <ProductImage uri={product?.images[0]?.url} />
        </View>
        <View style={styles.flex}>
          <Text variant="label" weight="semibold">
            {product?.nameBn ?? item.nameBn}
          </Text>
          <Text variant="caption" color={product ? 'textMuted' : 'danger'}>
            {product ? priceText(product) : 'এখন আর বিক্রি হচ্ছে না'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.nameBn} বাদ দিন`}
          onPress={() => remove(item.productId)}
          style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
        >
          <Trash2 size={20} color={colors.danger} />
        </Pressable>
      </View>
      {product ? (
        <View style={styles.between}>
          <QuantityInput
            value={item.quantity}
            onChange={(quantity) => setQuantity(item.productId, quantity)}
            label={`${item.nameBn}, পরিমাণ`}
          />
          <Text weight="semibold">{formatTaka(product.price * item.quantity)}</Text>
        </View>
      ) : null}
      {product && isShort(line) ? (
        <Text variant="caption" color="danger">
          {stockText(product)}। পরিমাণ না কমালে অর্ডার নিশ্চিত নাও হতে পারে।
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xl },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.sm },
  image: {
    width: 64,
    height: 64,
    overflow: 'hidden',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  remove: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  pressed: { opacity: 0.7 },
});
