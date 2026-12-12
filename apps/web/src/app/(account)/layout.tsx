import { AppShell } from '@/components/layout/app-shell';

/** Pages both customers and workers open (a booking is the customer's and the worker's job). */
export default function AccountLayout({ children }: LayoutProps<'/'>) {
  return <AppShell>{children}</AppShell>;
}
