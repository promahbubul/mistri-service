import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** The staff, opened from "আরও". */
export default function AdminStaffLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
