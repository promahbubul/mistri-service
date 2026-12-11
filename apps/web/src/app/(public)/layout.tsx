import Link from 'next/link';

import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Button } from '@/components/ui/button';

export default function PublicLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <SiteHeader
        actions={
          <>
            <Button asChild variant="ghost">
              <Link href="/workers">মিস্ত্রী খুঁজুন</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/login">লগইন</Link>
            </Button>
          </>
        }
      />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
