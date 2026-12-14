'use client';

import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';

export interface SidebarItem {
  label: string;
  icon: LucideIcon;
  /** Missing until that page is built; the item is shown disabled meanwhile. */
  href?: string;
  /** Only this exact path lights the item (a section's home, e.g. /admin). */
  exact?: boolean;
  /** A short count or note on the right, e.g. new jobs. */
  badge?: string;
  /** The badge asks for attention (orange) rather than just counting. */
  urgent?: boolean;
}

export interface SidebarGroup {
  title?: string;
  items: readonly SidebarItem[];
}

const itemClass =
  'flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

/** The menu of a signed-in area: groups of links, the current page lit. */
export function SidebarNav({ groups, label }: { groups: readonly SidebarGroup[]; label: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label={label} className="flex flex-col gap-5">
      {groups.map((group, i) => (
        <div key={group.title ?? i} className="flex flex-col gap-0.5">
          {group.title ? (
            <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{group.title}</p>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {group.items.map(({ label: text, icon: Icon, href, exact, badge, urgent }) => {
              if (!href) {
                return (
                  <li key={text}>
                    <span
                      aria-disabled
                      title="শীঘ্রই আসছে"
                      className={cn(itemClass, 'cursor-not-allowed text-muted-foreground/60')}
                    >
                      <Icon className="size-4" aria-hidden />
                      {text}
                    </span>
                  </li>
                );
              }
              const active = exact
                ? pathname === href
                : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      itemClass,
                      active
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                        : 'text-sidebar-foreground/80 hover:bg-muted hover:text-sidebar-foreground',
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{text}</span>
                    {badge ? (
                      <span
                        className={cn(
                          'rounded-full px-1.5 text-xs leading-5 font-semibold',
                          urgent
                            ? 'bg-action text-action-foreground'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
