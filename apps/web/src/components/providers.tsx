'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { Suspense, use, useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';

import { makeQueryClient } from '@/lib/query-client';

const MOCKING = process.env.NEXT_PUBLIC_API_MOCKING === 'enabled';

/**
 * Started once per page load, in the browser only. The mocks module is imported lazily so it is
 * never part of the normal bundle.
 */
const mockingReady: Promise<void> | null =
  MOCKING && typeof window !== 'undefined'
    ? import('@/mocks/browser').then(({ startMockWorker }) => startMockWorker())
    : null;

/** Holds the page until the fake API is listening, so no request slips past it. */
function WaitForMocking({ children }: { children: ReactNode }) {
  if (mockingReady) use(mockingReady);
  return children;
}

/** Client-side providers for the whole app. */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <Suspense>
        <WaitForMocking>{children}</WaitForMocking>
      </Suspense>
      <Toaster position="top-center" closeButton />
    </QueryClientProvider>
  );
}
