import type { Metadata } from 'next';

import { ProfileView } from '@/features/profile/components/profile-view';

export const metadata: Metadata = { title: 'আমার প্রোফাইল' };

export default function ProfilePage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold">আমার প্রোফাইল</h1>
      <ProfileView />
    </section>
  );
}
