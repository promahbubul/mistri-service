import { toBanglaDigits } from '@/contracts';
import { router } from 'expo-router';
import { ShoppingCart } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import { colors } from '@/theme';

import { useCart } from '../cart-store';

/** "কার্ট (৩)": how many different products are in it. */
export function CartButton() {
  const count = useCart((state) => state.items.length);
  return (
    <Button
      title={count > 0 ? `কার্ট (${toBanglaDigits(count)})` : 'কার্ট'}
      variant="outline"
      icon={<ShoppingCart size={18} color={colors.text} />}
      onPress={() => router.push('/shop/cart')}
    />
  );
}
