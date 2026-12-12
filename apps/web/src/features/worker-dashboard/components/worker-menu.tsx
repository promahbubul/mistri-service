import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@mistri/shared';
import {
  BriefcaseBusiness,
  ChevronRight,
  ClipboardList,
  MessageSquareWarning,
  Package,
  ReceiptText,
  ShoppingBag,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

interface MenuItem {
  href: string;
  title: string;
  icon: LucideIcon;
  note?: string;
}

const SHOP: MenuItem[] = [
  { href: '/shop', title: 'শপ: কাজের জিনিস', icon: ShoppingBag },
  { href: '/orders', title: 'আমার অর্ডার', icon: Package },
];

const COMPLAINTS: MenuItem = {
  href: '/complaints',
  title: 'অভিযোগ',
  icon: MessageSquareWarning,
};

const PROFILE: MenuItem = { href: '/profile', title: 'আমার প্রোফাইল', icon: UserRound };

const MY_WORK: MenuItem = {
  href: '/my-work',
  title: 'আমার দক্ষতা ও কাজের ছবি',
  icon: BriefcaseBusiness,
};

/** "আমার মেনু". Jobs and money are refused by the API until the worker is approved, so not shown. */
export function WorkerMenu({
  approved,
  dashboard,
}: {
  approved: boolean;
  dashboard?: WorkerDashboard;
}) {
  const all: MenuItem[] = [
    {
      href: '/jobs',
      title: 'আমার কাজ (বুকিং)',
      icon: ClipboardList,
      note: dashboard?.newBookings
        ? `${toBanglaDigits(dashboard.newBookings)}টি নতুন, অপেক্ষায়`
        : undefined,
    },
    PROFILE,
    MY_WORK,
    { href: '/earnings', title: 'আয় ও পেমেন্ট হিসাব', icon: Wallet },
    {
      href: '/commissions',
      title: 'কমিশন ও বকেয়া',
      icon: ReceiptText,
      note: dashboard?.commission.dueTotal
        ? `${formatTaka(dashboard.commission.dueTotal)} বকেয়া`
        : undefined,
    },
    ...SHOP,
    COMPLAINTS,
  ];
  const items = approved ? all : [PROFILE, MY_WORK, ...SHOP, COMPLAINTS];
  return (
    <nav aria-labelledby="worker-menu" className="flex flex-col gap-2">
      <h2 id="worker-menu" className="text-lg font-semibold">
        আমার মেনু
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map(({ href, title, icon: Icon, note }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex h-full min-h-16 items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Icon className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="flex-1">
                <span className="block font-medium">{title}</span>
                {note ? <span className="block text-sm text-muted-foreground">{note}</span> : null}
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
