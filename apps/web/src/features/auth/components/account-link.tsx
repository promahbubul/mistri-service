import { cookies } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';

import { Button } from '@/components/ui/button';
import { parseRole, ROLE_HOME, SESSION_COOKIE } from '@/server/session-cookies';

const LOGIN = { href: '/login', label: 'লগইন' };

/** "লগইন", or the way back to their own pages for someone who is signed in already. */
export function AccountLink() {
  return (
    // Only this button waits for the cookie; the page around it stays static.
    <Suspense fallback={<LinkButton {...LOGIN} />}>
      <AccountLinkForVisitor />
    </Suspense>
  );
}

async function AccountLinkForVisitor() {
  const role = parseRole((await cookies()).get(SESSION_COOKIE)?.value);
  return <LinkButton {...(role ? { href: ROLE_HOME[role], label: 'আমার পাতা' } : LOGIN)} />;
}

function LinkButton({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="outline" className="h-10 rounded-full px-4 text-sm font-semibold">
      <Link href={href}>{label}</Link>
    </Button>
  );
}
