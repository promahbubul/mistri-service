import { Bell, HardHat, Package } from 'lucide-react-native';

import { router } from 'expo-router';

import { AccountCard } from '@/components/account-card';
import { HelpCard } from '@/components/help-card';
import { SignOutButton } from '@/components/sign-out-button';
import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Screen } from '@/components/ui/screen';
import { colors } from '@/theme';

export default function CustomerProfileScreen() {
  return (
    <Screen title="প্রোফাইল">
      <AccountCard />
      <Card>
        <ListItem
          title="শপের অর্ডার"
          icon={<Package size={20} color={colors.primary} />}
          onPress={() => router.push('/orders')}
        />
        <ListItem
          title="নোটিফিকেশন"
          icon={<Bell size={20} color={colors.primary} />}
          onPress={() => router.push('/notifications')}
        />
        <ListItem
          title="মিস্ত্রী হিসেবে যোগ দিন"
          subtitle="NID দিয়ে নিবন্ধন করে কাজ পান"
          icon={<HardHat size={20} color={colors.action} />}
          onPress={() => router.push('/worker-apply')}
        />
      </Card>
      <HelpCard />
      <SignOutButton />
    </Screen>
  );
}
