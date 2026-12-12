import type { Metadata } from 'next';

import { AdminWorkersView } from '@/features/admin-workers/components/admin-workers-view';

export const metadata: Metadata = { title: 'মিস্ত্রী' };

export default function AdminWorkersPage() {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">মিস্ত্রী</h1>
        <p className="text-muted-foreground">
          নতুন আবেদন যাচাই করুন, দরকারে মিস্ত্রীকে নিষ্ক্রিয় বা চালু করুন।
        </p>
      </div>
      <AdminWorkersView />
    </section>
  );
}
