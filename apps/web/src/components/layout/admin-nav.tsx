'use client';

import { toBanglaDigits } from '@/contracts';
import {
  BadgeCheck,
  CalendarCheck,
  FileSpreadsheet,
  HandCoins,
  History,
  LayoutDashboard,
  MessageSquareText,
  MessageSquareWarning,
  Package,
  Settings,
  Shapes,
  ShoppingBag,
  Users,
  Wrench,
} from 'lucide-react';

import { useAdminStats } from '@/features/admin-dashboard/hooks';

import { SidebarNav, type SidebarGroup } from './sidebar-nav';

/** A waiting count on the item, or nothing when there is none. */
const waiting = (count: number | undefined) =>
  count ? { badge: toBanglaDigits(count), urgent: true } : {};

/** Admin menu, grouped by what the admin is doing; counts show what waits for them. */
export function AdminNav() {
  const stats = useAdminStats().data;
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
      ],
    },
    {
      title: 'সিস্টেম',
      items: [
        { label: 'বিভাগ ও এলাকা', icon: Shapes, href: '/admin/catalog' },
        { label: 'সেটিং', icon: Settings, href: '/admin/settings' },
        { label: 'SMS', icon: MessageSquareText, href: '/admin/sms' },
        { label: 'অডিট লগ', icon: History, href: '/admin/audit-logs' },
      ],
    },
  ];

  return <SidebarNav groups={groups} label="অ্যাডমিন মেনু" />;
}
