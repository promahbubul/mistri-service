import { Images, MapPin, Wrench } from 'lucide-react-native';

import { router } from 'expo-router';

import { AccountCard } from '@/components/account-card';
import { HelpCard } from '@/components/help-card';
import { SignOutButton } from '@/components/sign-out-button';
import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Screen } from '@/components/ui/screen';
import { colors } from '@/theme';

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
      </Card>
      <HelpCard />
      <SignOutButton />
    </Screen>
  );
}
