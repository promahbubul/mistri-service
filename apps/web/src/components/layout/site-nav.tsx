'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface NavItem {
  href: string;
  label: string;
}

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** The page links in a row (laptops and up). */
export function NavLinks({ items, className }: { items: readonly NavItem[]; className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="প্রধান মেনু" className={className}>
      <ul className="flex items-center gap-1">
        {items.map(({ href, label }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-full px-3.5 py-2 text-[0.95rem] font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                  active && 'bg-secondary text-secondary-foreground hover:bg-secondary',
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Phones and tablets: a menu button that opens the same links under the header. */
export function MobileNav({ items, className }: { items: readonly NavItem[]; className?: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // A link was followed: close the menu.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className={className}>
      <Button
        type="button"
        variant="ghost"
        className="size-10 rounded-full"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </Button>
      {open ? (
        <nav
          id="mobile-menu"
          aria-label="প্রধান মেনু"
          className="absolute inset-x-0 top-full border-b bg-background/95 shadow-soft backdrop-blur-xl"
        >
          <ul className="container-page flex flex-col gap-1 py-3">
            {items.map(({ href, label }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex h-12 items-center rounded-xl px-4 text-base font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                      active && 'bg-secondary text-secondary-foreground',
                    )}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
