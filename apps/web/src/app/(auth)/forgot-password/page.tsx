import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthCard } from '@/features/auth/components/auth-card';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';
import { SupportContact } from '@/features/auth/components/support-contact';

export const metadata: Metadata = { title: 'পাসওয়ার্ড ভুলে গেছেন' };

/** Reset with the OTP (decision 0007); support stays the way out when that does not work. */
export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="পাসওয়ার্ড ভুলে গেছেন?"
      footer={
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          লগইনে ফিরে যান
        </Link>
      }
    >
      <ResetPasswordForm />
      <div className="flex flex-col gap-2 border-t pt-4">
        <p className="text-sm text-muted-foreground">
          OTP দিয়ে না হলে, যে নম্বরে অ্যাকাউন্ট খুলেছেন সেই নম্বর থেকে সাপোর্টে কল করুন।
        </p>
        <SupportContact />
      </div>
    </AuthCard>
  );
}
