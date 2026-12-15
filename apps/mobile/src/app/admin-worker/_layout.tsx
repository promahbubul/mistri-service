import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** One worker, opened from the admin's "মিস্ত্রী". */
export default function AdminWorkerLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
