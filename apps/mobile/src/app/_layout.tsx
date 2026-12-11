import { useFonts } from '@expo-google-fonts/hind-siliguri';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { makeQueryClient, syncQueryFocusWithAppState } from '@/lib/query-client';
import { SessionProvider, useSession } from '@/lib/session';
import { colors, fontAssets } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [queryClient] = useState(makeQueryClient);

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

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
  const { role } = useSession();

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Screen name="index" />
      <Stack.Protected guard={role === null}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'CUSTOMER'}>
        <Stack.Screen name="(customer)" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'WORKER'}>
        <Stack.Screen name="(worker)" />
      </Stack.Protected>
    </Stack>
  );
}
