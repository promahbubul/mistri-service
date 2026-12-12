import type { Metadata } from 'next';

import { SettlementsView } from '@/features/admin-settlements/components/settlements-view';

export const metadata: Metadata = { title: 'পরিশোধ যাচাই' };

export default function AdminSettlementsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">পরিশোধ যাচাই</h1>
        <p className="text-muted-foreground">
          মিস্ত্রীর দেওয়া TrxID আমাদের অ্যাকাউন্টের সাথে মিলিয়ে অনুমোদন বা প্রত্যাখ্যান করুন।
        </p>
      </div>
      <SettlementsView />
    </section>
  );
}
