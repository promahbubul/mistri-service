import type { Metadata } from 'next';

import { AdminNav } from '@/components/layout/admin-nav';
import { Brand } from '@/components/layout/brand';

export const metadata: Metadata = {
  title: { default: 'অ্যাডমিন', template: '%s · অ্যাডমিন · মিস্ত্রী ২৪/৭' },
};

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex flex-col gap-4 border-b bg-sidebar p-4 md:sticky md:top-0 md:h-dvh md:w-60 md:border-r md:border-b-0">
        <Brand />
        <AdminNav />
      </aside>
      <main className="flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
