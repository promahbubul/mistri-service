import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { ComplaintFormPage } from '@/features/complaints/components/complaint-form';

export const metadata: Metadata = { title: 'নতুন অভিযোগ' };

export default function NewComplaintPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/complaints"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        আমার অভিযোগ
      </Link>
      <h1 className="text-2xl font-bold">নতুন অভিযোগ</h1>
      {/* The booking comes from the URL, which needs a Suspense boundary. */}
      <Suspense>
        <ComplaintFormPage />
      </Suspense>
    </section>
  );
}
