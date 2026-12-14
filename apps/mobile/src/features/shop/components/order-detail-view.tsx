import {
  canResubmitOrderPayment,
  DELIVERY_METHOD_LABELS,
  formatPhoneLocal,
  formatTaka,
  ORDER_STATUS_LABELS,
  toBanglaDigits,
  type OrderDetail,
  type OrderItem,
} from '@/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { DetailRow } from '@/features/bookings/components/booking-review';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { callSupport } from '@/lib/support';
import { colors, radius, spacing } from '@/theme';

import { useOrder } from '../hooks';
import { mayNeedRefund, orderHint, paymentText } from '../orders';

import { CancelOrderForm } from './cancel-order-form';
import { OrderStatusBadge } from './order-status-badge';
import { ProductImage } from './product-image';
import { ResubmitPayment } from './resubmit-payment';

/** One shop order: where it stands, what was bought, the money and the history. */
export function OrderDetailView({ id }: { id: string }) {
  const order = useOrder(id);

  // Checked by data: a failed refetch must not throw away a half-filled form.
  if (!order.data) {
    const error = order.error ? toApiError(order.error) : null;
    // 400: the id in the link is not an id at all.
    const notFound = error?.status === 404 || error?.status === 400;
    return (
      <Screen scroll={false}>
        <BackButton fallback="/orders" />
        {error ? (
          <ErrorState
            message={notFound ? 'এই অর্ডার পাওয়া যায়নি।' : error.message}
            onRetry={notFound ? undefined : () => void order.refetch()}
            retrying={order.isRefetching}
          />
        ) : (
          <ActivityIndicator
            style={styles.flex}
            size="large"
            color={colors.primary}
            accessibilityLabel="অর্ডার আনা হচ্ছে"
          />
        )}
      </Screen>
    );
  }
  return (
    <Screen
      edges={['top', 'bottom']}
      onRefresh={() => void order.refetch()}
      refreshing={order.isRefetching}
    >
      <BackButton fallback="/orders" />
      <OrderView order={order.data} />
    </Screen>
  );
}

function OrderView({ order }: { order: OrderDetail }) {
  const [cancelling, setCancelling] = useState(false);
  const canCancel = order.actions.includes('CANCEL');

  return (
    <>
      <View style={styles.between}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          অর্ডার {order.orderNo}
        </Text>
        <OrderStatusBadge status={order.status} />
      </View>
      {canResubmitOrderPayment(order) ? <ResubmitPayment order={order} /> : null}
      <HintCard order={order} />
      <Items order={order} />
      <Card>
        <Text variant="heading">ডেলিভারি আর টাকা</Text>
        <DetailRow label="কীভাবে নেবেন" value={DELIVERY_METHOD_LABELS[order.deliveryMethod]} />
        {order.address ? (
          <DetailRow
            label="ঠিকানা"
            value={[order.address, order.area?.nameBn].filter(Boolean).join(', ')}
          />
        ) : null}
        <DetailRow label="যোগাযোগের নম্বর" value={toBanglaDigits(formatPhoneLocal(order.phone))} />
        <DetailRow label="টাকা" value={paymentText(order)} />
        {order.trxId ? <DetailRow label="TrxID" value={order.trxId} /> : null}
        {order.senderAccount ? (
          <DetailRow
            label="যে নম্বর থেকে পাঠিয়েছেন"
            value={toBanglaDigits(formatPhoneLocal(order.senderAccount))}
          />
        ) : null}
        {order.note ? <DetailRow label="নোট" value={order.note} /> : null}
      </Card>
      <History order={order} />
      {canCancel && cancelling ? (
        <CancelOrderForm order={order} onClose={() => setCancelling(false)} />
      ) : canCancel ? (
        <Button
          title="অর্ডার বাতিল করুন"
          variant="outline"
          fullWidth
          onPress={() => setCancelling(true)}
        />
      ) : null}
    </>
  );
}

function HintCard({ order }: { order: OrderDetail }) {
  const hint = orderHint(order);
  if (!hint) return null;
  return (
    <Card>
      <Text accessibilityLiveRegion="polite">{hint}</Text>
      {order.cancelledReason ? <Text color="textMuted">কারণ: {order.cancelledReason}</Text> : null}
      {mayNeedRefund(order) ? (
        <>
          <Text color="textMuted">
            পাঠানো টাকা অ্যাডমিন হাতে ফেরত দেন। টাকা না পেলে আমাদের সাথে যোগাযোগ করুন।
          </Text>
          <Button title="সাপোর্টে ফোন করুন" variant="outline" onPress={callSupport} />
        </>
      ) : null}
    </Card>
  );
}

function Items({ order }: { order: OrderDetail }) {
  return (
    <Card>
      <Text variant="heading">জিনিসপত্র</Text>
      {order.items.map((item) => (
        <ItemRow key={item.id} item={item} />
      ))}
      <View style={styles.totals}>
        <Amount label="পণ্যের দাম" amount={formatTaka(order.subtotal)} />
        <Amount
          label="ডেলিভারি চার্জ"
          amount={order.deliveryFee === 0 ? 'নেই' : formatTaka(order.deliveryFee)}
        />
        <View style={styles.between}>
          <Text weight="semibold">মোট</Text>
          <Text variant="title" color="primary">
            {formatTaka(order.total)}
          </Text>
        </View>
      </View>
    </Card>
  );
}

function ItemRow({ item }: { item: OrderItem }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/shop/[id]', params: { id: item.productId } })}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View style={styles.image}>
        <ProductImage uri={item.imageUrl ?? undefined} />
      </View>
      <View style={styles.flex}>
        <Text variant="label">{item.nameBn}</Text>
        <Text variant="caption" color="textMuted">
          {formatTaka(item.unitPrice)} × {toBanglaDigits(item.quantity)}
        </Text>
      </View>
      <Text variant="label" weight="semibold">
        {formatTaka(item.lineTotal)}
      </Text>
    </Pressable>
  );
}

function Amount({ label, amount }: { label: string; amount: string }) {
  return (
    <View style={styles.between}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      <Text variant="label">{amount}</Text>
    </View>
  );
}

function History({ order: { history } }: { order: OrderDetail }) {
  return (
    <Card>
      <Text variant="heading">ইতিহাস</Text>
      {history.map((entry, i) => (
        <View key={`${entry.toStatus}-${entry.createdAt}`} style={styles.entry}>
          <View style={[styles.dot, i === history.length - 1 && styles.dotNow]} />
          <View style={styles.flex}>
            <Text variant="label" weight="semibold">
              {ORDER_STATUS_LABELS[entry.toStatus]}
            </Text>
            <Text variant="caption" color="textMuted">
              {formatDateTime(entry.createdAt)}
            </Text>
            {entry.note ? <Text variant="caption">{entry.note}</Text> : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.7 },
  image: { width: 56, height: 56, overflow: 'hidden', borderRadius: radius.md },
  totals: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  entry: { flexDirection: 'row', gap: spacing.sm },
  dot: {
    width: 10,
    height: 10,
    marginTop: 6,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  dotNow: { backgroundColor: colors.primary },
});
