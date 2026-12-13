import type { Metadata } from 'next';

import { AuditView } from '@/features/admin-audit/components/audit-view';

export const metadata: Metadata = { title: 'অডিট লগ' };

export default function AdminAuditLogsPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">অডিট লগ</h1>
        <p className="text-muted-foreground">কে কখন কী বদলেছে। এখানে কিছু বদলানো বা মোছা যায় না।</p>
      </div>
      <AuditView />
    </section>
  );
}
