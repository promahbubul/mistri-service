import { AppBar } from '@/components/ui/app-bar';
import { Screen } from '@/components/ui/screen';
import { DeleteAccountForm } from '@/features/auth/components/delete-account-form';

export default function DeleteAccountScreen() {
  return (
    <Screen edges={['top', 'bottom']}>
      <AppBar fallback="/" title="অ্যাকাউন্ট মুছে ফেলুন" />
      <DeleteAccountForm />
    </Screen>
  );
}
