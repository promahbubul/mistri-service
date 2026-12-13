import Link from 'next/link';

import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import type { NavItem } from '@/components/layout/site-nav';
import { Button } from '@/components/ui/button';
import { AccountLink } from '@/features/auth/components/account-link';

const NAV: readonly NavItem[] = [
  { href: '/', label: 'হোম' },
  { href: '/workers', label: 'মিস্ত্রী খুঁজুন' },
  { href: '/shop', label: 'শপ' },
  { href: '/become-worker', label: 'মিস্ত্রী হোন' },
  { href: '/contact', label: 'যোগাযোগ' },
];

export default function PublicLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <SiteHeader
        nav={NAV}
        actions={
          <>
            <Button
              asChild
              variant="action"
              className="hidden h-10 rounded-full px-5 text-sm font-semibold shadow-soft sm:inline-flex"
            >
              <Link href="/book">বুকিং দিন</Link>
            </Button>
            <AccountLink />
          </>
        }
      />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
