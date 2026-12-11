import { setupWorker } from 'msw/browser';

import { API_BASE_URL } from '@/lib/api-client';

import { createHandlers } from './handlers';

/** Start the fake API in the browser (only when NEXT_PUBLIC_API_MOCKING=enabled). */
export async function startMockWorker(): Promise<void> {
  const baseUrl = new URL(API_BASE_URL, window.location.origin).href;
  const worker = setupWorker(...createHandlers(baseUrl));
  // Requests to anything we do not mock (Next.js assets, fonts…) go to the network as usual.
  await worker.start({ onUnhandledFrame: 'bypass', quiet: true });
}
