import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** Shop orders → one order, for both roles. */
export default function OrdersLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
