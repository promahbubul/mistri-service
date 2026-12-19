import type { Metadata } from 'next';

import { AdminNav } from '@/components/layout/admin-nav';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { NewPasswordGate } from '@/features/auth/components/new-password-gate';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { StaffProfileLink } from '@/features/profile/components/staff-profile';
import { NotificationBell } from '@/features/notifications/components/notification-bell';

export const metadata: Metadata = {
  title: { default: 'অ্যাডমিন', template: '%s · অ্যাডমিন · মিস্ত্রী ২৪/৭' },
};

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <>
      <NewPasswordGate />
      <DashboardShell
        nav={<AdminNav />}
        sidebarFooter={
          <>
            <StaffProfileLink />
            <SignOutButton className="h-9 w-full justify-start px-3" />
          </>
        }
        actions={<NotificationBell admin />}
      >
        {children}
      </DashboardShell>
    </>
  );
}
