import { router } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { BrandHeader } from '@/features/auth/components/brand-header';
import { RegisterForm } from '@/features/auth/components/register-form';

export default function RegisterScreen() {
  return (
    <Screen edges={['top', 'bottom']}>
      <BrandHeader />
      <Card>
        <Text variant="heading">নতুন অ্যাকাউন্ট</Text>
        <Text color="textMuted">
          মিস্ত্রী বুক করতে অ্যাকাউন্ট খুলুন। মিস্ত্রী হিসেবে আবেদনও এখান থেকেই শুরু।
        </Text>
        <RegisterForm />
      </Card>
      <Button
        title="আগেই অ্যাকাউন্ট আছে? লগইন করুন"
        variant="ghost"
        fullWidth
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
      />
    </Screen>
  );
}
