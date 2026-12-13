import { CircleUserRound } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { NewPasswordGate } from '@/features/auth/components/new-password-gate';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { NotificationBell } from '@/features/notifications/components/notification-bell';

import { AccountNav } from './account-nav';
import { DashboardShell } from './dashboard-shell';

/** Layout for signed-in customer and worker pages. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <NewPasswordGate />
      <DashboardShell
        nav={<AccountNav />}
        sidebarFooter={<SignOutButton className="h-9 w-full justify-start px-3" />}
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
      >
        {children}
      </DashboardShell>
    </>
  );
}
