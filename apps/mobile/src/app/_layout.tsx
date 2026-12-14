import { useFonts } from '@expo-google-fonts/hind-siliguri';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { PushListener } from '@/features/notifications/components/push-listener';
import { makeQueryClient, syncQueryFocusWithAppState } from '@/lib/query-client';
import { SessionProvider, useSession } from '@/lib/session';
import { colors, fontAssets } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [queryClient] = useState(makeQueryClient);

  useEffect(syncQueryFocusWithAppState, []);

  // Keep the splash screen until the Bangla font is ready. If it fails, carry on with the
  // system font rather than leaving the user on the splash screen.
  if (!fontsLoaded && !fontError) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </SessionProvider>
    </QueryClientProvider>
  );
}

/**
 * Role guards: a screen group exists only while its guard is true, so a customer can never open
 * worker screens and vice versa. `index` sends the user to the right place.
 * These guards only shape the UI; the API checks permissions on every request.
 */
function RootNavigator() {
  const { status, role, user } = useSession();
  const mustChangePassword = user?.mustChangePassword ?? false;

  // The splash screen stays up while the saved session is checked, so nobody sees the login
  // screen flash before their home screen.
  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);

  return (
    <>
      {user && role !== null && !mustChangePassword ? <PushListener userId={user.id} /> : null}
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        <Stack.Screen name="index" />
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={role !== null}>
          <Stack.Screen name="change-password" />
        </Stack.Protected>
        <Stack.Protected guard={role === 'CUSTOMER' && !mustChangePassword}>
          <Stack.Screen name="(customer)" />
          {/* Worker list and profile, and the booking form, full screen on top of the tabs. */}
          <Stack.Screen name="workers" />
          <Stack.Screen name="book" />
        </Stack.Protected>
        <Stack.Protected guard={role === 'WORKER' && !mustChangePassword}>
          <Stack.Screen name="(worker)" />
          {/* Skills, areas, price and portfolio, full screen on top of the tabs. */}
          <Stack.Screen name="my-work" />
          {/* Commission dues and paying them. */}
          <Stack.Screen name="commissions" />
          {/* Earnings by month and the commission payments sent. */}
          <Stack.Screen name="earnings" />
          {/* The worker's own reviews. */}
          <Stack.Screen name="my-ratings" />
        </Stack.Protected>
        {/* One booking: the customer's own, or a job given to the worker. */}
        <Stack.Protected guard={(role === 'CUSTOMER' || role === 'WORKER') && !mustChangePassword}>
          <Stack.Screen name="booking" />
        </Stack.Protected>
        {/* The shop (decision 0006), complaints and notifications, for both roles. */}
        <Stack.Protected guard={role !== null && !mustChangePassword}>
          <Stack.Screen name="shop" />
          <Stack.Screen name="orders" />
          <Stack.Screen name="complaints" />
          <Stack.Screen name="notifications" />
          {/* Photo and name. */}
          <Stack.Screen name="account" />
        </Stack.Protected>
        {/* A customer applies; a rejected worker applies again. Both roles keep it while the role changes. */}
        <Stack.Protected guard={role !== null && !mustChangePassword}>
          <Stack.Screen name="worker-apply" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
