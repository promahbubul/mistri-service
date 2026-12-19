import type { Metadata } from 'next';

import { PageHeader } from '@/components/layout/page-header';
import { AnnouncementButton } from '@/features/notifications/components/announcement-button';
import { NotificationList } from '@/features/notifications/components/notification-list';

export const metadata: Metadata = { title: 'নোটিফিকেশন' };

export default function AdminNotificationsPage() {
  return (
    <section className="flex w-full flex-col gap-4">
      <PageHeader title="নোটিফিকেশন" actions={<AnnouncementButton />} />
      <NotificationList admin />
    </section>
  );
}
