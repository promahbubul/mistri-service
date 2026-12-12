import type { Metadata } from 'next';

import { AuthCard } from '@/features/auth/components/auth-card';
import { ChangePasswordForm } from '@/features/auth/components/change-password-form';

export const metadata: Metadata = { title: 'পাসওয়ার্ড বদলান' };

export default function ChangePasswordPage() {
  return (
    <AuthCard
      title="পাসওয়ার্ড বদলান"
      description="নিরাপত্তার জন্য নতুন একটি পাসওয়ার্ড দিন। অন্য সব ডিভাইস থেকে লগআউট হয়ে যাবে।"
    >
      <ChangePasswordForm />
    </AuthCard>
  );
}
