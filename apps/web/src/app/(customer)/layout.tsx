import { AppShell } from '@/components/layout/app-shell';

export default function CustomerLayout({ children }: LayoutProps<'/'>) {
  return <AppShell>{children}</AppShell>;
}
