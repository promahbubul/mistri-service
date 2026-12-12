import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { ApiError } from './api-error';

/** Errors that will not fix themselves on retry (bad input, no permission, not found…). */
function isPermanent(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Network blips and 5xx get two more tries; 4xx do not.
        retry: (failureCount, error) => !isPermanent(error) && failureCount < 2,
      },
      mutations: {
        // Never resend a booking or payment by accident.
        retry: false,
      },
    },
  });
}

/**
 * React Native has no window focus, so tell TanStack Query when the app comes back to the
 * foreground: stale data (bookings, dues) refreshes, and polling pauses in the background.
 * Returns the cleanup function.
 */
export function syncQueryFocusWithAppState(): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const subscription = AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });
  return () => subscription.remove();
}
