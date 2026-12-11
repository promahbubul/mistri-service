import type { Metadata } from 'next';

import { WorkerProfilePage } from '@/features/worker-search/components/worker-profile-page';

export const metadata: Metadata = { title: 'মিস্ত্রীর প্রোফাইল' };

/** Rendered in the browser for now; the SEO version (server-rendered, own title) is Phase H. */
export default function WorkerPage() {
  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6">
      <WorkerProfilePage />
    </section>
  );
}
