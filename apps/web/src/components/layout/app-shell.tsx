import type { ReactNode } from 'react';

import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { NotificationBell } from '@/features/notifications/components/notification-bell';

import { SiteHeader } from './site-header';

/** Layout for signed-in customer and worker pages. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader
        actions={
          <>
            <NotificationBell />
            <SignOutButton />
          </>
        }
      />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
