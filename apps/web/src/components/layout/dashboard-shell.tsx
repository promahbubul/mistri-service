import type { ReactNode } from 'react';

import { ThemeToggle } from '@/components/theme/theme-toggle';

import { Brand } from './brand';
import { MobileSidebar } from './mobile-sidebar';

/**
 * Every signed-in area (admin, customer, worker): a sidebar on laptops (a slide-in menu on
 * phones), a top bar with `actions`, and the page.
 */
export function DashboardShell({
  nav,
  sidebarFooter,
  actions,
  children,
}: {
  nav: ReactNode;
  sidebarFooter?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const sidebar = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">{nav}</div>
      {sidebarFooter ? <div className="shrink-0 border-t p-3">{sidebarFooter}</div> : null}
    </>
  );

  return (
    <div className="flex flex-1">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-sidebar lg:flex 2xl:w-72">
        <div className="flex h-16 shrink-0 items-center border-b px-5">
          <Brand size="sm" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col">{sidebar}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-backdrop-filter:bg-surface/85">
          <div className="flex h-16 items-center gap-2 px-3 sm:px-6 lg:px-8">
            <MobileSidebar>{sidebar}</MobileSidebar>
            <Brand size="sm" className="lg:hidden" />
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              {actions}
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
