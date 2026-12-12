import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { ProfileEditForm } from '@/features/worker-profile/components/profile-edit-form';

export const metadata: Metadata = { title: 'তথ্য বদলান' };

export default function ProfileEditPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/my-work"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        আমার দক্ষতা ও কাজের ছবি
      </Link>
      <h1 className="text-2xl font-bold">তথ্য বদলান</h1>
      <ProfileEditForm />
    </section>
  );
}
