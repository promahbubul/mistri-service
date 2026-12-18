import { router } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';
import { SupportCallButton } from '@/features/auth/components/support-call';

/** Reset with the OTP (decision 0007); support stays the way out when that does not work. */
export default function ForgotPasswordScreen() {
  return (
    <Screen title="পাসওয়ার্ড ভুলে গেছেন?" edges={['top', 'bottom']}>
      <Card>
        <ResetPasswordForm />
      </Card>
      <Text variant="caption" color="textMuted">
        OTP দিয়ে না হলে, যে নম্বরে অ্যাকাউন্ট খুলেছেন সেই নম্বর থেকে সাপোর্টে কল করুন।
      </Text>
      <SupportCallButton />
      <Button
        title="লগইনে ফিরে যান"
        variant="ghost"
        fullWidth
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
      />
    </Screen>
  );
}
