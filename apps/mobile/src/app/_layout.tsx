import { useFonts } from 'expo-font';
import { QueryClientProvider } from '@tanstack/react-query';
import { isStaff } from '@/contracts';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { NotificationPrompt } from '@/features/permissions/notification-prompt';
import { PermissionProvider } from '@/features/permissions/permission-provider';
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
        <PermissionProvider>
          <StatusBar style="dark" />
          <RootNavigator />
          <NotificationPrompt />
        </PermissionProvider>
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
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Screen name="index" />
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={role !== null}>
        <Stack.Screen name="change-password" />
      </Stack.Protected>
      {/* Customers and workers delete their own account; staff accounts are closed by an admin. */}
      <Stack.Protected guard={(role === 'CUSTOMER' || role === 'WORKER') && !mustChangePassword}>
        <Stack.Screen name="delete-account" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'CUSTOMER' && !mustChangePassword}>
        <Stack.Screen name="(customer)" />
        {/* Asked once right after registering: book a worker or apply to work as one. */}
        <Stack.Screen name="welcome" />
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
      </Stack.Protected>
      <Stack.Protected guard={isStaff(role) && !mustChangePassword}>
        <Stack.Screen name="(admin)" />
        {/* Screens opened from the tabs, full screen on top of them. */}
        <Stack.Screen name="admin-worker" />
        <Stack.Screen name="admin-customers" />
        <Stack.Screen name="admin-customer" />
        <Stack.Screen name="admin-complaints" />
        <Stack.Screen name="admin-contact-messages" />
        <Stack.Screen name="admin-orders" />
        <Stack.Screen name="admin-order" />
        <Stack.Screen name="admin-products" />
        <Stack.Screen name="admin-product" />
        <Stack.Screen name="admin-catalog" />
        <Stack.Screen name="admin-stores" />
      </Stack.Protected>
      {/* Money, settings, reports and the audit log: the admin only, not the manager (decision 0010). */}
      <Stack.Protected guard={role === 'ADMIN' && !mustChangePassword}>
        <Stack.Screen name="admin-settlements" />
        <Stack.Screen name="admin-commissions" />
        <Stack.Screen name="admin-audit" />
        <Stack.Screen name="admin-settings" />
        <Stack.Screen name="admin-sms" />
        <Stack.Screen name="admin-staff" />
        <Stack.Screen name="admin-reports" />
        <Stack.Screen name="admin-store-sales" />
      </Stack.Protected>
      {/* One booking: the customer's own, a job given to the worker, or any for the admin. */}
      <Stack.Protected guard={role !== null && !mustChangePassword}>
        <Stack.Screen name="booking" />
      </Stack.Protected>
      {/* Products of the platform, for both roles (decision 0006). */}
      <Stack.Protected guard={role !== null && !mustChangePassword}>
        <Stack.Screen name="shop" />
      </Stack.Protected>
      {/* A customer applies; a rejected worker applies again. Both roles keep it while the role changes. */}
      <Stack.Protected guard={role !== null && !mustChangePassword}>
        <Stack.Screen name="worker-apply" />
      </Stack.Protected>
    </Stack>
  );
}
