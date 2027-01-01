'use client';

import {
  Bell,
  CalendarCheck,
  ChevronRight,
  FileText,
  HardHat,
  KeyRound,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  Phone,
  ScrollText,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { ErrorState } from '@/components/feedback/error-state';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { useMe } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api-error';

import { ProfileCard } from './profile-card';

interface MenuItem {
  href: string;
  title: string;
  icon: LucideIcon;
}

const CUSTOMER: MenuItem[] = [
  { href: '/bookings', title: 'আমার বুকিং', icon: CalendarCheck },
  { href: '/orders', title: 'শপের অর্ডার', icon: Package },
  { href: '/complaints', title: 'অভিযোগ', icon: MessageSquareWarning },
  { href: '/notifications', title: 'নোটিফিকেশন', icon: Bell },
  { href: '/become-worker', title: 'মিস্ত্রী হিসেবে যোগ দিন', icon: HardHat },
];

/** The rest of a worker's pages are on the dashboard. */
const WORKER: MenuItem[] = [
  { href: '/dashboard', title: 'আমার ড্যাশবোর্ড', icon: LayoutDashboard },
  { href: '/notifications', title: 'নোটিফিকেশন', icon: Bell },
];

const HELP: MenuItem[] = [
  { href: '/change-password', title: 'পাসওয়ার্ড বদলান', icon: KeyRound },
  { href: '/contact', title: 'সাপোর্টে যোগাযোগ', icon: Phone },
  { href: '/privacy', title: 'গোপনীয়তা নীতি', icon: ShieldCheck },
  { href: '/terms', title: 'ব্যবহারের শর্ত', icon: FileText },
  { href: '/policies', title: 'নীতিমালা', icon: ScrollText },
];

/** "আমার প্রোফাইল" of a customer or worker, and the way out. */
export function ProfileView() {
  const me = useMe();
  return (
    <div className="flex flex-col gap-6">
      {me.data ? (
        <>
          <ProfileCard user={me.data} />
          <Menu title="আমার পাতা" items={me.data.role === 'WORKER' ? WORKER : CUSTOMER} />
        </>
      ) : me.isError ? (
        <ErrorState
          message={toApiError(me.error).message}
          onRetry={() => void me.refetch()}
          retrying={me.isRefetching}
        />
      ) : (
        <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">আপনার তথ্য আনা হচ্ছে…</span>
        </div>
      )}
      {/* These work without the profile too, above all signing out. */}
      <Menu title="নিরাপত্তা ও সাহায্য" items={HELP} />
      <SignOutButton className="h-11 w-full border bg-card text-destructive sm:w-fit sm:px-6" />
    </div>
  );
}

function Menu({ title, items }: { title: string; items: MenuItem[] }) {
  return (
    <nav aria-label={title} className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {items.map(({ href, title: label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex min-h-12 items-center gap-3 px-4 py-2 font-medium outline-none hover:bg-muted focus-visible:bg-muted"
            >
              <Icon className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="flex-1">{label}</span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
