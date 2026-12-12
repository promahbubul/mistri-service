import type { Metadata } from 'next';

import { NotificationList } from '@/features/notifications/components/notification-list';

export const metadata: Metadata = { title: 'নোটিফিকেশন' };

export default function NotificationsPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-2">
      <h1 className="text-2xl font-bold">নোটিফিকেশন</h1>
      <NotificationList />
    </section>
  );
}
