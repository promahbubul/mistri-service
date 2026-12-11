import type { ReactNode } from 'react';

import { SiteHeader } from './site-header';

/** Layout for signed-in customer and worker pages. The user menu joins the header in K3. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
