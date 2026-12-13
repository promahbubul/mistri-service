import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { ComplaintList } from '@/features/complaints/components/complaint-list';

export const metadata: Metadata = { title: 'আমার অভিযোগ' };

export default function ComplaintsPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">আমার অভিযোগ</h1>
        <Button asChild variant="action" className="h-11 px-4">
          <Link href="/complaints/new">
            <Plus aria-hidden />
            নতুন অভিযোগ
          </Link>
        </Button>
      </div>
      <ComplaintList />
    </section>
  );
}
