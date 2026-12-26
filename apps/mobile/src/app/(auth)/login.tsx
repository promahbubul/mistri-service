import { router } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { AuthFooterLink } from '@/features/auth/components/auth-footer-link';
import { BrandHeader } from '@/features/auth/components/brand-header';
import { LoginForm } from '@/features/auth/components/login-form';

export default function LoginScreen() {
  return (
    <Screen plain edges={['top', 'bottom']}>
      <BrandHeader />
      <Text variant="title">লগইন</Text>
      <LoginForm />
      <AuthFooterLink
        question="অ্যাকাউন্ট নেই?"
        action="নিবন্ধন করুন"
        onPress={() => router.push('/register')}
      />
    </Screen>
  );
}
