'use client';

import {
  BadgeCheck,
  CalendarCheck,
  FileSpreadsheet,
  HandCoins,
  History,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  Settings,
  Shapes,
  ShoppingBag,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  icon: LucideIcon;
  /** Missing until that admin page is built; the item is shown disabled meanwhile. */
  href?: string;
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'ড্যাশবোর্ড', icon: LayoutDashboard, href: '/admin' },
  { label: 'বুকিং', icon: CalendarCheck, href: '/admin/bookings' },
  { label: 'মিস্ত্রী', icon: Wrench, href: '/admin/workers' },
  { label: 'গ্রাহক', icon: Users },
  { label: 'পরিশোধ যাচাই', icon: BadgeCheck, href: '/admin/settlements' },
  { label: 'কমিশন', icon: HandCoins, href: '/admin/commissions' },
  { label: 'অর্ডার', icon: ShoppingBag, href: '/admin/orders' },
  { label: 'পণ্য', icon: Package, href: '/admin/products' },
  { label: 'বিভাগ ও এলাকা', icon: Shapes, href: '/admin/catalog' },
  { label: 'অভিযোগ', icon: MessageSquareWarning, href: '/admin/complaints' },
  { label: 'রিপোর্ট', icon: FileSpreadsheet, href: '/admin/reports' },
  { label: 'অডিট লগ', icon: History, href: '/admin/audit-logs' },
  { label: 'সেটিং', icon: Settings, href: '/admin/settings' },
];

const itemClass =
  'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap';

/** Admin menu: a sidebar column on desktop, a scrollable row on phones. */
export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="অ্যাডমিন মেনু" className="flex gap-1 overflow-x-auto md:flex-col">
      {NAV_ITEMS.map(({ label, icon: Icon, href }) => {
        if (!href) {
          return (
            <span
              key={label}
              aria-disabled
              title="শীঘ্রই আসছে"
              className={cn(itemClass, 'cursor-not-allowed text-muted-foreground/60')}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </span>
          );
        }
        // A page under a section (/admin/workers/:id) keeps its item lit; /admin is under nothing.
        const active = pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={label}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              itemClass,
              active
                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                : 'text-sidebar-foreground hover:bg-muted',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
