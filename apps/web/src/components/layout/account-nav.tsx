'use client';

import { formatTaka, toBanglaDigits } from '@/contracts';
import {
  Bell,
  BriefcaseBusiness,
  CalendarCheck,
  CalendarPlus,
  ClipboardList,
  HardHat,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  ReceiptText,
  Search,
  ShoppingBag,
  UserRound,
  Wallet,
} from 'lucide-react';

import { useMe } from '@/features/auth/hooks';
import { useMyWorkerProfile } from '@/features/worker-apply/hooks';
import { useWorkerDashboard } from '@/features/worker-dashboard/hooks';

import { SidebarNav, type SidebarGroup } from './sidebar-nav';

const SHOP: SidebarGroup = {
  title: 'শপ',
  items: [
    { label: 'কাজের জিনিস কিনুন', icon: ShoppingBag, href: '/shop' },
    { label: 'আমার অর্ডার', icon: Package, href: '/orders' },
  ],
};

const ACCOUNT: SidebarGroup = {
  title: 'অ্যাকাউন্ট',
  items: [
    { label: 'নোটিফিকেশন', icon: Bell, href: '/notifications' },
    { label: 'অভিযোগ', icon: MessageSquareWarning, href: '/complaints' },
    { label: 'আমার প্রোফাইল', icon: UserRound, href: '/profile' },
  ],
};

const CUSTOMER: readonly SidebarGroup[] = [
  {
    items: [
      { label: 'ড্যাশবোর্ড', icon: LayoutDashboard, href: '/overview' },
      { label: 'নতুন বুকিং', icon: CalendarPlus, href: '/book' },
      { label: 'আমার বুকিং', icon: CalendarCheck, href: '/bookings' },
      { label: 'মিস্ত্রী খুঁজুন', icon: Search, href: '/workers' },
    ],
  },
  SHOP,
  ACCOUNT,
  { items: [{ label: 'মিস্ত্রী হিসেবে যোগ দিন', icon: HardHat, href: '/become-worker' }] },
];

/** The customer's or the worker's menu. Jobs and money wait for the worker's approval. */
export function AccountNav() {
  const me = useMe();
  const role = me.data?.role;
  const worker = role === 'WORKER';
  const profile = useMyWorkerProfile(worker);
  const approved = profile.data?.status === 'APPROVED';
  const dashboard = useWorkerDashboard(approved).data;

  if (!role) {
    return (
      <div aria-busy className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-9 animate-pulse rounded-md bg-muted" />
        ))}
        <span className="sr-only">মেনু আনা হচ্ছে…</span>
      </div>
    );
  }
  if (!worker) return <SidebarNav groups={CUSTOMER} label="আমার মেনু" />;

  const groups: SidebarGroup[] = [
    {
      items: [
        { label: 'ড্যাশবোর্ড', icon: LayoutDashboard, href: '/dashboard' },
        ...(approved
          ? [
              {
                label: 'আমার কাজ',
                icon: ClipboardList,
                href: '/jobs',
                ...(dashboard?.newBookings
                  ? { badge: toBanglaDigits(dashboard.newBookings), urgent: true }
                  : {}),
              },
            ]
          : []),
        { label: 'দক্ষতা ও কাজের ছবি', icon: BriefcaseBusiness, href: '/my-work' },
      ],
    },
    ...(approved
      ? [
          {
            title: 'টাকা-পয়সা',
            items: [
              { label: 'আয় ও পেমেন্ট', icon: Wallet, href: '/earnings' },
              {
                label: 'কমিশন ও বকেয়া',
                icon: ReceiptText,
                href: '/commissions',
                ...(dashboard?.commission.dueTotal
                  ? { badge: formatTaka(dashboard.commission.dueTotal), urgent: true }
                  : {}),
              },
            ],
          },
        ]
      : []),
    SHOP,
    ACCOUNT,
  ];
  return <SidebarNav groups={groups} label="আমার মেনু" />;
}
