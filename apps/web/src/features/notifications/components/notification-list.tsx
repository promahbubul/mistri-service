'use client';

import { toBanglaDigits, type Notification } from '@/contracts';
import { Bell, CheckCheck } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useMarkAllRead, useNotifications, useOpenNotification, useUnreadCount } from '../hooks';
import { notificationHref, notificationsPath } from '../notifications';

/** The caller's notifications, newest first; the unread ones stand out. */
export function NotificationList({ admin = false }: { admin?: boolean }) {
  const list = useNotifications();
  const notifications = list.data?.pages.flatMap((page) => page.data) ?? [];

  if (list.isPending) {
    return (
      <ul aria-busy className="flex flex-col gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
        <li className="sr-only">নোটিফিকেশন আনা হচ্ছে…</li>
      </ul>
    );
  }
  if (list.isError && notifications.length === 0) {
    return (
      <ErrorState
        message={toApiError(list.error).message}
        onRetry={() => void list.refetch()}
        retrying={list.isRefetching}
      />
    );
  }
  if (notifications.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        illustration="notifications"
        title="কোনো নোটিফিকেশন নেই"
        description={
          admin
            ? 'নতুন বুকিং, অর্ডার বা অভিযোগ এলে এখানে দেখাবে।'
            : 'আপনার বুকিং, অর্ডার বা অভিযোগের খবর এখানে আসবে।'
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <UnreadBar />
      <ul className="flex flex-col gap-3">
        {notifications.map((notification) => (
          <li key={notification.id}>
            <NotificationCard notification={notification} admin={admin} />
          </li>
        ))}
      </ul>
      {list.isFetchNextPageError ? (
        <ErrorState onRetry={() => void list.fetchNextPage()} />
      ) : list.hasNextPage ? (
        <Button
          variant="outline"
          size="lg"
          className="h-11 self-center px-6"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          {list.isFetchingNextPage ? 'আনা হচ্ছে…' : 'আরও দেখুন'}
        </Button>
      ) : null}
    </div>
  );
}

function UnreadBar() {
  const unread = useUnreadCount().data ?? 0;
  const markAll = useMarkAllRead();
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
      <p role="status" className="text-muted-foreground">
        {unread > 0 ? `${toBanglaDigits(unread)}টি নতুন` : 'নতুন কিছু নেই'}
      </p>
      {unread > 0 ? (
        <Button
          variant="outline"
          className="h-11 bg-card px-4"
          disabled={markAll.isPending}
          onClick={() =>
            markAll.mutate(undefined, {
              onError: (error) => toast.error(toApiError(error).message),
            })
          }
        >
          <CheckCheck aria-hidden />
          সব পড়া হয়েছে
        </Button>
      ) : null}
    </div>
  );
}

function NotificationCard({ notification, admin }: { notification: Notification; admin: boolean }) {
  const open = useOpenNotification();
  const unread = notification.readAt === null;
  return (
    <Link
      // One that leads nowhere stays here and is only marked as read.
      href={notificationHref(notification, admin) ?? notificationsPath(admin)}
      onClick={() => {
        if (unread) open.mutate(notification.id);
      }}
      className={cn(
        'flex gap-3 rounded-xl border px-4 py-3 transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50',
        unread ? 'border-primary/40 bg-primary/10' : 'bg-card',
      )}
    >
      <span
        aria-hidden
        className={cn('mt-2 size-2 shrink-0 rounded-full', unread && 'bg-primary')}
      />
      <span className="flex min-w-0 flex-col gap-1">
        <span className={unread ? 'font-semibold' : 'font-medium'}>
          {notification.title}
          {unread ? <span className="sr-only"> (নতুন)</span> : null}
        </span>
        <span className="break-words">{notification.body}</span>
        <span className="text-sm text-muted-foreground">
          {formatDateTime(notification.createdAt)}
        </span>
      </span>
    </Link>
  );
}
