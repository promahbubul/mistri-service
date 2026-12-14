import {
  canResubmitOrderPayment,
  formatTaka,
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
} from '@/contracts';
import { router } from 'expo-router';
import { ShoppingBag } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterChips } from '@/components/ui/filter-chips';
import { PagedList } from '@/components/ui/paged-list';
import { Text } from '@/components/ui/text';
import { formatDate } from '@/lib/format';
import { colors, radius, spacing } from '@/theme';

import { useOrderList } from '../hooks';
import { itemsText, paymentText } from '../orders';

import { OrderStatusBadge } from './order-status-badge';
import { ProductImage } from './product-image';

/** "আমার অর্ডার": the caller's shop orders, newest first. */
export function OrderListView() {
  const [status, setStatus] = useState<OrderStatus | undefined>(undefined);
  const list = useOrderList(status);
  return (
    <PagedList
      list={list}
      loadingLabel="অর্ডার আনা হচ্ছে"
      renderItem={(order) => <OrderCard order={order} />}
      header={
        <>
          <BackButton fallback="/" />
          <Text variant="title" accessibilityRole="header">
            আমার অর্ডার
          </Text>
          <FilterChips
            values={ORDER_STATUSES}
            labels={ORDER_STATUS_LABELS}
            value={status}
            onChange={setStatus}
          />
        </>
      }
      empty={
        status ? (
          <EmptyState icon={ShoppingBag} title="এই অবস্থায় কোনো অর্ডার নেই" />
        ) : (
          <EmptyState
            icon={ShoppingBag}
            title="এখনো কোনো অর্ডার নেই"
            description="শপ থেকে জিনিস কিনলে অর্ডার এখানে দেখতে পাবেন।"
            actionLabel="শপ দেখুন"
            onAction={() => router.push('/shop')}
          />
        )
      }
    />
  );
}

function OrderCard({ order }: { order: Order }) {
  const rejected = canResubmitOrderPayment(order);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/orders/[id]', params: { id: order.id } })}
      style={({ pressed }) => [styles.card, rejected && styles.rejected, pressed && styles.pressed]}
    >
      <View style={styles.between}>
        <Text weight="semibold">{order.orderNo}</Text>
        <OrderStatusBadge status={order.status} />
      </View>
      <View style={styles.row}>
        <View style={styles.image}>
          <ProductImage uri={order.items[0]?.imageUrl ?? undefined} />
        </View>
        <View style={styles.flex}>
          <Text variant="label">{itemsText(order.items)}</Text>
          <Text variant="caption" color="textMuted">
            {formatDate(order.createdAt)}
          </Text>
        </View>
      </View>
      {rejected ? (
        <Text variant="label" color="danger">
          টাকা মেলেনি, TrxID আবার দিতে হবে
        </Text>
      ) : null}
      <View style={styles.between}>
        <Text variant="caption" color="textMuted" style={styles.flex}>
          {paymentText(order)}
        </Text>
        <Text weight="semibold" color="primary">
          {formatTaka(order.total)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  rejected: { borderWidth: 1, borderColor: colors.danger },
  pressed: { opacity: 0.85 },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  image: { width: 56, height: 56, overflow: 'hidden', borderRadius: radius.md },
});
