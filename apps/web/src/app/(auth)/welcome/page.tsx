import type { Metadata } from 'next';

import { AuthCard } from '@/features/auth/components/auth-card';
import { WelcomeChoice } from '@/features/auth/components/welcome-choice';

export const metadata: Metadata = { title: 'স্বাগতম' };

export default function WelcomePage() {
  return (
    <AuthCard title="স্বাগতম!" description="আপনার অ্যাকাউন্ট খোলা হয়েছে। এখন কী করতে চান?">
      <WelcomeChoice />
    </AuthCard>
  );
}
