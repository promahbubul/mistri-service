import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthCard } from '@/features/auth/components/auth-card';
import { SupportContact } from '@/features/auth/components/support-contact';

export const metadata: Metadata = { title: 'পাসওয়ার্ড ভুলে গেছেন' };

/** No self-service reset: support checks who is calling and the admin sets a temporary password. */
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
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
        <li>যে নম্বরে অ্যাকাউন্ট খুলেছেন, সেই নম্বর থেকে সাপোর্টে কল করুন।</li>
        <li>যাচাইয়ের পর আপনাকে একটি অস্থায়ী পাসওয়ার্ড দেওয়া হবে।</li>
        <li>সেটা দিয়ে লগইন করলে নতুন পাসওয়ার্ড বানাতে বলা হবে।</li>
      </ol>
      <SupportContact />
    </AuthCard>
  );
}
