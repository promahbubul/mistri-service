import {
  USER_STATUS_LABELS,
  formatPhoneLocal,
  toBanglaDigits,
  type AdminCustomer,
} from '@/contracts';
import { Phone, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AdminList, AdminRow } from '@/components/admin-list';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { formatDate } from '@/lib/format';
import { personSearchText } from '@/lib/search';
import { colors, spacing } from '@/theme';

import { useAdminCustomers } from '../hooks';

import { ResetPasswordCard } from './reset-password-card';

/** Customers, newest first. A row opens a sheet to call them or reset the password. */
export function AdminCustomerListView() {
  const [q, setQ] = useState<string | undefined>(undefined);
  const [open, setOpen] = useState<AdminCustomer | null>(null);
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
          onPress={() => setOpen(customer)}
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
      overlay={
        open ? (
          <BottomSheet visible title={open.name ?? 'গ্রাহক'} onClose={() => setOpen(null)}>
            <CustomerSummary customer={open} />
            <Text variant="caption" color="textMuted">
              {`যোগ দিয়েছেন ${formatDate(open.createdAt)}${open.lastLoginAt ? ` · শেষ লগইন ${formatDate(open.lastLoginAt)}` : ''}`}
            </Text>
            <Button
              title="ফোন করুন"
              variant="outline"
              icon={<Phone size={16} color={colors.text} />}
              onPress={() => void Linking.openURL(`tel:${open.phone}`)}
            />
            <ResetPasswordCard userId={open.id} name={open.name} phone={open.phone} />
          </BottomSheet>
        ) : null
      }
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
