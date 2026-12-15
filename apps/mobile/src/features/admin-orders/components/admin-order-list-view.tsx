import {
  DELIVERY_METHODS,
  DELIVERY_METHOD_LABELS,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  formatPhoneLocal,
  formatTaka,
  toBanglaDigits,
  type AdminOrder,
  type DeliveryMethod,
  type OrderStatus,
  type PaymentStatus,
} from '@/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { ShoppingBag } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminFilterSheet, AdminList, AdminRow } from '@/components/admin-list';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { formatDateTime } from '@/lib/format';
import { searchText } from '@/lib/search';
import { spacing } from '@/theme';

import { useAdminOrders } from '../hooks';

import { OrderStatusBadge } from './order-status-badge';

const pick = <T extends string>(all: readonly T[], value: string | undefined): T | undefined =>
  all.find((item) => item === value);

/** Everyone's shop orders, newest first. The filters live in the address. */
export function AdminOrderListView() {
  const params = useLocalSearchParams<{ status?: string; payment?: string; delivery?: string }>();
  const status = pick(ORDER_STATUSES, params.status);
  const paymentStatus = pick(PAYMENT_STATUSES, params.payment);
  const deliveryMethod = pick(DELIVERY_METHODS, params.delivery);
  const [q, setQ] = useState<string | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAdminOrders({ status, paymentStatus, deliveryMethod, q });
  const filterCount = [status, paymentStatus, deliveryMethod].filter(Boolean).length;

  const reset = () =>
    router.setParams({ status: undefined, payment: undefined, delivery: undefined });

  return (
    <AdminList
      title="অর্ডার"
      back="/admin-more"
      list={list}
      keyOf={(order) => order.id}
      renderItem={(order) => <OrderRow order={order} />}
      search={{
        value: q,
        onSearch: (typed) => setQ(searchText(typed)),
        placeholder: 'অর্ডার নম্বর বা TrxID',
        maxLength: 30,
      }}
      filter={{ count: filterCount, onOpen: () => setSheetOpen(true) }}
      summary={
        filterCount > 0
          ? [
              status ? ORDER_STATUS_LABELS[status] : null,
              paymentStatus ? `টাকা: ${PAYMENT_STATUS_LABELS[paymentStatus]}` : null,
              deliveryMethod ? DELIVERY_METHOD_LABELS[deliveryMethod] : null,
            ]
              .filter(Boolean)
              .join(' · ')
          : undefined
      }
      onClear={() => {
        reset();
        setQ(undefined);
      }}
      filtered={filterCount > 0 || q !== undefined}
      empty={{
        icon: ShoppingBag,
        title: 'এখনো কোনো অর্ডার নেই',
        description: 'কেউ শপ থেকে কিছু কিনলে এখানে দেখা যাবে।',
      }}
      overlay={
        <AdminFilterSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onReset={reset}
          active={filterCount > 0}
        >
          <Choices<OrderStatus>
            title="অবস্থা"
            all={ORDER_STATUSES}
            labels={ORDER_STATUS_LABELS}
            value={status}
            onChange={(value) => router.setParams({ status: value })}
          />
          <Choices<PaymentStatus>
            title="টাকা"
            all={PAYMENT_STATUSES}
            labels={PAYMENT_STATUS_LABELS}
            value={paymentStatus}
            onChange={(value) => router.setParams({ payment: value })}
          />
          <Choices<DeliveryMethod>
            title="নেওয়া"
            all={DELIVERY_METHODS}
            labels={DELIVERY_METHOD_LABELS}
            value={deliveryMethod}
            onChange={(value) => router.setParams({ delivery: value })}
          />
        </AdminFilterSheet>
      }
    />
  );
}

function Choices<T extends string>({
  title,
  all,
  labels,
  value,
  onChange,
}: {
  title: string;
  all: readonly T[];
  labels: Record<T, string>;
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}) {
  return (
    <SheetSection title={title}>
      <OptionRow label="সব" selected={value === undefined} onPress={() => onChange(undefined)} />
      {all.map((item) => (
        <OptionRow
          key={item}
          label={labels[item]}
          selected={value === item}
          onPress={() => onChange(item)}
        />
      ))}
    </SheetSection>
  );
}

function OrderRow({ order }: { order: AdminOrder }) {
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <AdminRow
      accessibilityLabel={`অর্ডার ${order.orderNo}, ${ORDER_STATUS_LABELS[order.status]}`}
      onPress={() => router.push({ pathname: '/admin-order/[id]', params: { id: order.id } })}
    >
      <View style={styles.top}>
        <Text variant="heading">{order.orderNo}</Text>
        <OrderStatusBadge status={order.status} />
      </View>
      <Text variant="label">
        {order.buyer.name ?? 'নাম নেই'} · {formatPhoneLocal(order.phone)}
      </Text>
      <Text variant="caption" color="textMuted">
        {`${toBanglaDigits(count)}টি জিনিস · ${DELIVERY_METHOD_LABELS[order.deliveryMethod]} · ${PAYMENT_STATUS_LABELS[order.paymentStatus]}`}
      </Text>
      <View style={styles.top}>
        <Text variant="caption" color="textMuted">
          {formatDateTime(order.createdAt)}
        </Text>
        <Text variant="label" weight="semibold" color="primary">
          {formatTaka(order.total)}
        </Text>
      </View>
    </AdminRow>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
