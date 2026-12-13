import type { Metadata } from 'next';

import { AdminNav } from '@/components/layout/admin-nav';
import { Brand } from '@/components/layout/brand';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { NewPasswordGate } from '@/features/auth/components/new-password-gate';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { NotificationBell } from '@/features/notifications/components/notification-bell';

export const metadata: Metadata = {
  title: { default: 'অ্যাডমিন', template: '%s · অ্যাডমিন · মিস্ত্রী ২৪/৭' },
};

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <NewPasswordGate />
      <aside className="flex flex-col gap-4 border-b bg-sidebar p-4 md:sticky md:top-0 md:h-dvh md:w-64 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2">
          <Brand size="sm" />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <NotificationBell admin />
            {/* Phones: next to the logo. Desktop: at the foot of the sidebar. */}
            <SignOutButton className="md:hidden" />
          </div>
        </div>
        <AdminNav />
        <SignOutButton className="hidden justify-start md:mt-auto md:flex" />
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6 lg:p-8">{children}</main>
    </div>
  );
}
