import { PageHeader } from '@/components/layout/page-header';
import { AdminDashboardView } from '@/features/admin-dashboard/components/admin-dashboard-view';

export default function AdminDashboardPage() {
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="অ্যাডমিন ড্যাশবোর্ড" description="কী অপেক্ষায় আছে আর ব্যবসা কেমন চলছে।" />
      <AdminDashboardView />
    </section>
  );
}
