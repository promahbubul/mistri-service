'use client';

import { ErrorState } from '@/components/feedback/error-state';

/** A page of the admin panel crashed: the sidebar stays, the page offers to try again. */
export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return <ErrorState message="পেজটা খোলা যায়নি। আবার চেষ্টা করুন।" onRetry={() => retry()} />;
}
