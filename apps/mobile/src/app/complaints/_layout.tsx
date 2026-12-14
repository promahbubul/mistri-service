import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** The caller's complaints and making a new one, for both roles. */
export default function ComplaintsLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
