import { ROLE_LABELS, STAFF_ROLES, type StaffRole } from '@/contracts';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import { Text } from '@/components/ui/text';
import { spacing } from '@/theme';

const ROLE_HINTS: Record<StaffRole, string> = {
  ADMIN: 'সব কিছু: টাকা-পয়সা, সেটিং, SMS, রিপোর্ট, অডিট লগ আর স্টাফ।',
  MANAGER: 'রোজকার কাজ: বুকিং, মিস্ত্রী, গ্রাহক, অভিযোগ, রিভিউ, অর্ডার, পণ্য, বিভাগ ও এলাকা।',
};

/** Admin or manager, with what the chosen role may do. */
export function RolePicker({
  value,
  onChange,
}: {
  value: StaffRole;
  onChange: (role: StaffRole) => void;
}) {
  return (
    <View style={styles.field}>
      <Text variant="label">রোল</Text>
      <View style={styles.row}>
        {STAFF_ROLES.map((role) => (
          <Chip
            key={role}
            label={ROLE_LABELS[role]}
            selected={role === value}
            onPress={() => onChange(role)}
          />
        ))}
      </View>
      <Text variant="caption" color="textMuted">
        {ROLE_HINTS[value]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.sm },
});
