import { AdminDashboardView } from '@/features/admin-dashboard/components/admin-dashboard-view';

export default function AdminDashboardPage() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">অ্যাডমিন ড্যাশবোর্ড</h1>
      <AdminDashboardView />
    </section>
  );
}
