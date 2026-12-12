import type { Metadata } from 'next';

import { NotificationList } from '@/features/notifications/components/notification-list';

export const metadata: Metadata = { title: 'নোটিফিকেশন' };

export default function AdminNotificationsPage() {
  return (
    <section className="flex max-w-3xl flex-col gap-2">
      <h1 className="text-2xl font-bold">নোটিফিকেশন</h1>
      <NotificationList admin />
    </section>
  );
}
