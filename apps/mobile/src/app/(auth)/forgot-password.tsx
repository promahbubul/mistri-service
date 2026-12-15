import { router } from 'expo-router';
import { Phone } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';
import { callSupport, SUPPORT_SOON_MESSAGE, supportPhoneLabel } from '@/lib/support';
import { colors } from '@/theme';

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
      {supportPhoneLabel ? (
        <Button
          title={`সাপোর্টে কল করুন: ${supportPhoneLabel}`}
          variant="outline"
          fullWidth
          icon={<Phone size={18} color={colors.text} />}
          onPress={callSupport}
        />
      ) : (
        <Text color="textMuted">{SUPPORT_SOON_MESSAGE}</Text>
      )}
      <Button
        title="লগইনে ফিরে যান"
        variant="ghost"
        fullWidth
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
      />
    </Screen>
  );
}
