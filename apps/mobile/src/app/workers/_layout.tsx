import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** Worker list → profile, opened from the customer home on top of the tabs. */
export default function WorkersLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
