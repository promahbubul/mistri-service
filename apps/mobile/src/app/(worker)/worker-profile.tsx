import { Images, KeyRound, MapPin, Phone, Trash2, Wrench } from 'lucide-react-native';

import { router } from 'expo-router';

import { AccountCard } from '@/components/account-card';
import { SignOutButton } from '@/components/sign-out-button';
import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Screen } from '@/components/ui/screen';
import { SupportContactItems } from '@/features/auth/components/support-contact-items';
import { callSupport } from '@/lib/support';
import { colors } from '@/theme';

/** Profile menu; items without onPress get their screen in later tasks. */
export default function WorkerProfileScreen() {
  return (
    <Screen title="প্রোফাইল">
      <AccountCard />
      <Card>
        <ListItem
          title="আমার দক্ষতা"
          icon={<Wrench size={20} color={colors.primary} />}
          onPress={() => router.push('/my-work/edit')}
        />
        <ListItem
          title="কাজের এলাকা"
          icon={<MapPin size={20} color={colors.primary} />}
          onPress={() => router.push('/my-work/edit')}
        />
        <ListItem
          title="কাজের ছবি"
          icon={<Images size={20} color={colors.primary} />}
          onPress={() => router.push('/my-work')}
        />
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
