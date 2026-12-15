import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** One shop order, opened from the admin's "অর্ডার". */
export default function AdminOrderLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
