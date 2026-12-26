import { router } from 'expo-router';

import { AppBar } from '@/components/ui/app-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { AuthFooterLink } from '@/features/auth/components/auth-footer-link';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';
import { SupportCallButton } from '@/features/auth/components/support-call';

/** Reset with the OTP (decision 0007); support stays the way out when that does not work. */
export default function ForgotPasswordScreen() {
  return (
    <Screen plain edges={['top', 'bottom']}>
      <AppBar fallback="/login" title="পাসওয়ার্ড ভুলে গেছেন?" />
      <ResetPasswordForm />
      <Text variant="caption" color="textMuted">
        OTP দিয়ে না হলে, যে নম্বরে অ্যাকাউন্ট খুলেছেন সেই নম্বর থেকে সাপোর্টে কল করুন।
      </Text>
      <SupportCallButton />
      <AuthFooterLink
        question="পাসওয়ার্ড মনে পড়েছে?"
        action="লগইন করুন"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
      />
    </Screen>
  );
}
