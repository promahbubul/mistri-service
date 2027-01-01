import type { Metadata } from 'next';

import { AdminContactMessagesView } from '@/features/admin-contact-messages/components/admin-contact-messages-view';

export const metadata: Metadata = { title: 'যোগাযোগের বার্তা' };

export default function AdminContactMessagesPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">যোগাযোগের বার্তা</h1>
        <p className="text-muted-foreground">
          ওয়েবসাইটের যোগাযোগ ফর্ম থেকে আসা বার্তা। ফোন করে কথা বলুন, তারপর অবস্থা বদলে দিন।
        </p>
      </div>
      <AdminContactMessagesView />
    </section>
  );
}
