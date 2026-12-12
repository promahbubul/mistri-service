'use client';

import { toBanglaDigits } from '@mistri/shared';
import { Bell } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';

import { useUnreadCount } from '../hooks';
import { badgeText, notificationsPath } from '../notifications';

/**
 * The bell in the header of every signed-in page. Not on the public pages: there an expired session
 * would send a visitor who only looks around to the login page.
 */
export function NotificationBell({ admin = false }: { admin?: boolean }) {
  const unread = useUnreadCount().data ?? 0;
  return (
    <Button asChild variant="ghost" className="relative size-11">
      <Link
        href={notificationsPath(admin)}
        aria-label={unread > 0 ? `নোটিফিকেশন, ${toBanglaDigits(unread)}টি নতুন` : 'নোটিফিকেশন'}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 ? (
          <span
            aria-hidden
            className="absolute top-0.5 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-semibold text-destructive-foreground"
          >
            {badgeText(unread)}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
