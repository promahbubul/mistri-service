import { QueryClient } from '@tanstack/react-query';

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
