import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** Products → one product, opened from the customer home or the worker's menu on top of the tabs. */
export default function ShopLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
