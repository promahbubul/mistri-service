import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** One booking, opened from "আমার বুকিং" (customer) or "আমার কাজ" (worker). */
export default function BookingLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
