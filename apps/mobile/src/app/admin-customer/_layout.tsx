import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** One customer, opened from the list of "গ্রাহক". */
export default function AdminCustomerLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
