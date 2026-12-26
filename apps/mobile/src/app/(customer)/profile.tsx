import { HardHat, KeyRound, Phone, Trash2 } from 'lucide-react-native';

import { router } from 'expo-router';

import { AccountCard } from '@/components/account-card';
import { SignOutButton } from '@/components/sign-out-button';
import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Screen } from '@/components/ui/screen';
import { SupportContactItems } from '@/features/auth/components/support-contact-items';
import { callSupport } from '@/lib/support';
import { colors } from '@/theme';

/** Profile menu. */
export default function CustomerProfileScreen() {
  return (
    <Screen title="প্রোফাইল">
      <AccountCard />
      <Card>
        <ListItem
          title="মিস্ত্রী হিসেবে যোগ দিন"
          subtitle="NID দিয়ে নিবন্ধন করে কাজ পান"
          icon={<HardHat size={20} color={colors.action} />}
          onPress={() => router.push('/worker-apply')}
        />
      </Card>
      <Card>
        <ListItem
          title="পাসওয়ার্ড বদলান"
          icon={<KeyRound size={20} color={colors.primary} />}
          onPress={() => router.push('/change-password')}
        />
        <ListItem
          title="সাপোর্টে ফোন করুন"
          icon={<Phone size={20} color={colors.primary} />}
          onPress={() => void callSupport()}
        />
        <SupportContactItems />
        <ListItem
          title="অ্যাকাউন্ট মুছে ফেলুন"
          icon={<Trash2 size={20} color={colors.danger} />}
          onPress={() => router.push('/delete-account')}
        />
      </Card>
      <SignOutButton />
    </Screen>
  );
}
