import Link from 'next/link';

import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Button } from '@/components/ui/button';
import { AccountLink } from '@/features/auth/components/account-link';

export default function PublicLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <SiteHeader
        actions={
          <>
            <Button asChild variant="ghost" size="lg">
              <Link href="/workers">
                মিস্ত্রী<span className="max-sm:sr-only"> খুঁজুন</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" size="lg">
              <Link href="/shop">শপ</Link>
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
