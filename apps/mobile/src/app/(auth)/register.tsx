import { router } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { AuthFooterLink } from '@/features/auth/components/auth-footer-link';
import { BrandHeader } from '@/features/auth/components/brand-header';
import { RegisterForm } from '@/features/auth/components/register-form';

export default function RegisterScreen() {
  return (
    <Screen plain edges={['top', 'bottom']}>
      <BrandHeader />
      <RegisterForm />
      <AuthFooterLink
        question="অ্যাকাউন্ট আছে?"
        action="লগইন করুন"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
      />
    </Screen>
  );
}
