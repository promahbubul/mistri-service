import { SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'পাতাটি পাওয়া যায়নি' };

/** Any address the site does not have. */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center">
      <SearchX className="size-12 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      <h1 className="text-2xl font-bold">পাতাটি পাওয়া যায়নি</h1>
      <p className="max-w-sm text-muted-foreground">
        ঠিকানাটা ভুল হতে পারে, অথবা পাতাটা সরিয়ে ফেলা হয়েছে।
      </p>
      <Button asChild size="lg" className="mt-2 h-11 px-6">
        <Link href="/">হোমে ফিরুন</Link>
      </Button>
    </main>
  );
}
