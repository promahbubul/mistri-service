import { ORDER_MAX_LINES, PRODUCT_UNIT_LABELS, toBanglaDigits, type Product } from '@/contracts';
import { router } from 'expo-router';
import { ShoppingCart } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors, spacing } from '@/theme';

import { useCart } from '../cart-store';

import { QuantityInput } from './quantity-input';

export function AddToCart({ product }: { product: Product }) {
  const [quantity, setQuantity] = useState(1);
  const [full, setFull] = useState(false);
  const add = useCart((state) => state.add);
  const inCart = useCart(
    (state) => state.items.find((item) => item.productId === product.id)?.quantity ?? 0,
  );
  const unit = PRODUCT_UNIT_LABELS[product.unit];

  return (
    <View style={styles.box}>
      {product.stock === 0 ? (
        <Text color="textMuted">এখন স্টকে নেই। স্টক এলে কিনতে পারবেন।</Text>
      ) : (
        <>
          <View style={styles.row}>
            <QuantityInput value={quantity} onChange={setQuantity} label={`কত ${unit}`} />
            <Text>{unit}</Text>
          </View>
          <FormError
            message={
              full ? `কার্টে সর্বোচ্চ ${toBanglaDigits(ORDER_MAX_LINES)} রকম পণ্য রাখা যায়` : null
            }
          />
          <Button
            title="কার্টে রাখুন"
            variant="action"
            fullWidth
            icon={<ShoppingCart size={18} color={colors.actionForeground} />}
            onPress={() => {
              const added = add(product, quantity);
              setFull(!added);
              if (added) setQuantity(1);
            }}
          />
        </>
      )}
      {inCart > 0 ? (
        <View style={styles.row}>
          <Text
            weight="semibold"
            color="primary"
            style={styles.flex}
            accessibilityLiveRegion="polite"
          >
            কার্টে {toBanglaDigits(inCart)} {unit} আছে
          </Text>
          <Button title="কার্ট দেখুন" variant="ghost" onPress={() => router.push('/shop/cart')} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
