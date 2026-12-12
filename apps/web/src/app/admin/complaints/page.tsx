import type { Metadata } from 'next';

import { AdminComplaintsView } from '@/features/admin-complaints/components/admin-complaints-view';

export const metadata: Metadata = { title: 'অভিযোগ' };

export default function AdminComplaintsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">অভিযোগ</h1>
        <p className="text-muted-foreground">
          দুই পক্ষের সাথে কথা বলুন, তারপর সিদ্ধান্ত লিখে অভিযোগ বন্ধ করুন।
        </p>
      </div>
      <AdminComplaintsView />
    </section>
  );
}
