import { AppShell } from '@/components/layout/app-shell';

export default function WorkerLayout({ children }: LayoutProps<'/'>) {
  return <AppShell>{children}</AppShell>;
}
