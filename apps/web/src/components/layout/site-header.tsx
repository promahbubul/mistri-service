import type { ReactNode } from 'react';

import { ThemeToggle } from '@/components/theme/theme-toggle';

import { Brand } from './brand';
import { MobileNav, NavLinks, type NavItem } from './site-nav';

/**
 * Top bar of every page outside the admin area. `nav` are the page links (a menu on phones),
 * `actions` sit on the right next to the light/dark switch.
 */
export function SiteHeader({ nav, actions }: { nav?: readonly NavItem[]; actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl supports-backdrop-filter:bg-background/70">
      <div className="container-page flex h-16 items-center gap-3 2xl:h-20">
        <Brand priority />
        {nav ? <NavLinks items={nav} className="ml-6 hidden lg:flex" /> : null}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {actions}
          <ThemeToggle />
          {nav ? <MobileNav items={nav} className="lg:hidden" /> : null}
        </div>
      </div>
    </header>
  );
}
