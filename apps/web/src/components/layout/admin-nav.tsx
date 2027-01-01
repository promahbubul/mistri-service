'use client';

import { canOpenAdminSection, toBanglaDigits, type AdminSection } from '@/contracts';
import {
  BadgeCheck,
  CalendarCheck,
  FileSpreadsheet,
  HandCoins,
  History,
  Inbox,
  LayoutDashboard,
  MessageSquareText,
  MessageSquareWarning,
  Package,
  Settings,
  Shapes,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';

import { useAdminStats } from '@/features/admin-dashboard/hooks';
import { useMe } from '@/features/auth/hooks';

import { SidebarNav, type SidebarGroup } from './sidebar-nav';

/** A waiting count on the item, or nothing when there is none. */
const waiting = (count: number | undefined) =>
  count ? { badge: toBanglaDigits(count), urgent: true } : {};

/** "/admin/sms" → "sms"; "/admin" is the dashboard. */
const sectionOf = (href: string) => (href.split('/')[2] ?? 'dashboard') as AdminSection;

/**
 * Staff menu, grouped by what they are doing; counts show what waits for them. A manager sees
 * only the sections a manager may open (contracts/staff.ts).
 */
export function AdminNav() {
  const stats = useAdminStats().data;
  const role = useMe().data?.role;
  const cards = stats?.cards;

  const groups: SidebarGroup[] = [
    {
      items: [{ label: 'ড্যাশবোর্ড', icon: LayoutDashboard, href: '/admin', exact: true }],
    },
    {
      title: 'পরিচালনা',
      items: [
        {
          label: 'বুকিং',
          icon: CalendarCheck,
          href: '/admin/bookings',
          ...waiting(cards?.pendingBookings),
        },
        {
          label: 'মিস্ত্রী',
          icon: Wrench,
          href: '/admin/workers',
          ...waiting(cards?.pendingWorkerApplications),
        },
        { label: 'গ্রাহক', icon: Users, href: '/admin/customers' },
        {
          label: 'অভিযোগ',
          icon: MessageSquareWarning,
          href: '/admin/complaints',
          ...waiting(cards?.openComplaints),
        },
        { label: 'রিভিউ', icon: Star, href: '/admin/reviews' },
        { label: 'যোগাযোগের বার্তা', icon: Inbox, href: '/admin/contact-messages' },
      ],
    },
    {
      title: 'টাকা-পয়সা',
      items: [
        {
          label: 'পরিশোধ যাচাই',
          icon: BadgeCheck,
          href: '/admin/settlements',
          ...waiting(cards?.pendingSettlements),
        },
        { label: 'কমিশন', icon: HandCoins, href: '/admin/commissions' },
        { label: 'রিপোর্ট', icon: FileSpreadsheet, href: '/admin/reports' },
      ],
    },
    {
      title: 'শপ',
      items: [
        {
          label: 'অর্ডার',
          icon: ShoppingBag,
          href: '/admin/orders',
          ...waiting(stats?.shop?.pendingOrders),
        },
        { label: 'পণ্য', icon: Package, href: '/admin/products' },
        { label: 'দোকান', icon: Store, href: '/admin/stores' },
        { label: 'বিক্রি ও লাভ', icon: TrendingUp, href: '/admin/store-sales' },
      ],
    },
    {
      title: 'সিস্টেম',
      items: [
        { label: 'বিভাগ ও এলাকা', icon: Shapes, href: '/admin/catalog' },
        { label: 'সেটিং', icon: Settings, href: '/admin/settings' },
        { label: 'SMS', icon: MessageSquareText, href: '/admin/sms' },
        { label: 'স্টাফ', icon: ShieldCheck, href: '/admin/staff' },
        { label: 'অডিট লগ', icon: History, href: '/admin/audit-logs' },
      ],
    },
  ];
  // Until the user is known, show the manager's menu: never a link that ends in a redirect.
  const visible = groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !item.href || canOpenAdminSection(role ?? 'MANAGER', sectionOf(item.href)),
      ),
    }))
    .filter((group) => group.items.length > 0);

  return <SidebarNav groups={visible} label="অ্যাডমিন মেনু" />;
}
