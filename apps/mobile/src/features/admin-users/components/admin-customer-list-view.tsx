import {
  USER_STATUS_LABELS,
  formatPhoneLocal,
  toBanglaDigits,
  type AdminCustomer,
} from '@/contracts';
import { router } from 'expo-router';
import { Users } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminList, AdminRow } from '@/components/admin-list';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { personSearchText } from '@/lib/search';
import { spacing } from '@/theme';

import { useAdminCustomers } from '../hooks';

/** Customers, newest first. A row opens the customer's own screen. */
export function AdminCustomerListView() {
  const [q, setQ] = useState<string | undefined>(undefined);
  const list = useAdminCustomers(q);

  return (
    <AdminList
      title="গ্রাহক"
      back="/admin-more"
      list={list}
      keyOf={(customer) => customer.id}
      renderItem={(customer) => (
        <AdminRow
          accessibilityLabel={customer.name ?? formatPhoneLocal(customer.phone)}
          onPress={() =>
            router.push({ pathname: '/admin-customer/[id]', params: { id: customer.id } })
          }
        >
          <CustomerSummary customer={customer} />
        </AdminRow>
      )}
      search={{
        value: q,
        onSearch: (typed) => setQ(personSearchText(typed)),
        placeholder: 'নাম বা ফোন নম্বর',
        maxLength: 60,
      }}
      onClear={() => setQ(undefined)}
      filtered={q !== undefined}
      empty={{
        icon: Users,
        title: 'এখনো কোনো গ্রাহক নেই',
        description: 'কেউ অ্যাকাউন্ট খুললে এখানে দেখা যাবে।',
      }}
    />
  );
}

function CustomerSummary({ customer }: { customer: AdminCustomer }) {
  return (
    <View style={styles.row}>
      <Avatar uri={customer.avatarUrl} name={customer.name ?? '?'} size={44} />
      <View style={styles.text}>
        <Text variant="label" weight="semibold">
          {customer.name ?? 'নাম দেওয়া নেই'}
        </Text>
        <Text variant="caption" color="textMuted">
          {formatPhoneLocal(customer.phone)}
        </Text>
        <Text variant="caption" color="textMuted">
          {`বুকিং ${toBanglaDigits(customer.bookingCount)} · অর্ডার ${toBanglaDigits(customer.orderCount)}`}
        </Text>
      </View>
      {customer.status === 'ACTIVE' ? null : (
        <Badge label={USER_STATUS_LABELS[customer.status]} tone="danger" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: 2 },
});
