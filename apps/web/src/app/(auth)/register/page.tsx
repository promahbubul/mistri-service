import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthCard } from '@/features/auth/components/auth-card';
import { RegisterForm } from '@/features/auth/components/register-form';

export const metadata: Metadata = { title: 'নতুন অ্যাকাউন্ট' };

export default function RegisterPage() {
  return (
    <AuthCard
      title="নতুন অ্যাকাউন্ট"
      description="মিস্ত্রী বুক করতে বা মিস্ত্রী হিসেবে আবেদন করতে অ্যাকাউন্ট খুলুন।"
      footer={
        <>
          আগেই অ্যাকাউন্ট আছে?{' '}
          <Link
            href="/login"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            লগইন করুন
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthCard>
  );
}
