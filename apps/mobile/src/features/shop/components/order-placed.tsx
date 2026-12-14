import {
  formatPhoneLocal,
  formatTaka,
  PAYMENT_METHOD_LABELS,
  toBanglaDigits,
  type Order,
} from '@/contracts';
import { router } from 'expo-router';
import { CircleCheckBig } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { colors, spacing } from '@/theme';

/** The order number and what happens next. */
export function OrderPlaced({ order }: { order: Order }) {
  const phone = toBanglaDigits(formatPhoneLocal(order.phone));
  return (
    <Card style={styles.card}>
      <CircleCheckBig size={48} color={colors.primary} strokeWidth={1.5} />
      <Text variant="heading" style={styles.center} accessibilityLiveRegion="polite">
        অর্ডার দেওয়া হয়েছে
      </Text>
      <Text weight="semibold" style={styles.center} selectable>
        অর্ডার নম্বর {order.orderNo} · মোট {formatTaka(order.total)}
      </Text>
      <Text color="textMuted" style={styles.center}>
        {order.paymentMethod === 'CASH'
          ? 'অ্যাডমিন দেখে অর্ডার নিশ্চিত করবেন। জিনিস হাতে পাওয়ার সময় নগদ টাকা দেবেন।'
          : `অ্যাডমিন আপনার ${PAYMENT_METHOD_LABELS[order.paymentMethod]} টাকা (TrxID ${order.trxId ?? ''}) মিলিয়ে দেখে অর্ডার নিশ্চিত করবেন।`}
      </Text>
      <Text color="textMuted" style={styles.center}>
        {order.deliveryMethod === 'HOME_DELIVERY'
          ? `আপনার ঠিকানায় পৌঁছে দেওয়া হবে। দরকার হলে ${phone} নম্বরে ফোন করা হবে।`
          : `নেওয়ার জন্য তৈরি হলে ${phone} নম্বরে জানানো হবে।`}
      </Text>
      <Button
        title="অর্ডার দেখুন"
        variant="action"
        fullWidth
        onPress={() => {
          // Back from the order leads to the shop, not to a finished checkout.
          router.dismissTo('/shop');
          router.push({ pathname: '/orders/[id]', params: { id: order.id } });
        }}
      />
      <Button
        title="শপে ফিরুন"
        variant="outline"
        fullWidth
        onPress={() => router.dismissTo('/shop')}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  center: { textAlign: 'center' },
});
