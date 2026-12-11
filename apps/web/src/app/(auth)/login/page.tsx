import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { AuthCard } from '@/features/auth/components/auth-card';
import { LoginForm } from '@/features/auth/components/login-form';

export const metadata: Metadata = { title: 'লগইন' };

export default function LoginPage() {
  return (
    <AuthCard
      title="লগইন"
      description="মোবাইল নম্বর আর পাসওয়ার্ড দিন।"
      footer={
        <>
          অ্যাকাউন্ট নেই?{' '}
          <Link
            href="/register"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            নতুন অ্যাকাউন্ট খুলুন
          </Link>
        </>
      }
    >
      {/* LoginForm reads ?next=, which needs a Suspense boundary. */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
