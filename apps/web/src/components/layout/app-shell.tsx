import { CircleUserRound } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { NewPasswordGate } from '@/features/auth/components/new-password-gate';
import { NotificationBell } from '@/features/notifications/components/notification-bell';

import { SiteHeader } from './site-header';

/** Layout for signed-in customer and worker pages. Signing out is on the profile page. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <NewPasswordGate />
      <SiteHeader
        actions={
          <>
            <NotificationBell />
            <Button asChild variant="ghost" className="size-11">
              <Link href="/profile" aria-label="আমার প্রোফাইল">
                <CircleUserRound className="size-5" aria-hidden />
              </Link>
            </Button>
          </>
        }
      />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
