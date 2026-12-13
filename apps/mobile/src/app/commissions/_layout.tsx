import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** "কমিশন ও বকেয়া" and paying it, opened from the worker's dashboard. */
export default function CommissionsLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
