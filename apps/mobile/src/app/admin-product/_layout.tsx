import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** A new product or one to change, opened from the admin's "পণ্য". */
export default function AdminProductLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
