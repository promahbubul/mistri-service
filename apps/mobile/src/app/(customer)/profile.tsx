import { Info, KeyRound, Phone } from 'lucide-react-native';

import { SignOutButton } from '@/components/sign-out-button';
import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Screen } from '@/components/ui/screen';
import { colors } from '@/theme';

/** Placeholder menu; each item gets its screen in later tasks. */
export default function CustomerProfileScreen() {
  return (
    <Screen title="প্রোফাইল">
      <Card>
        <ListItem title="পাসওয়ার্ড বদলান" icon={<KeyRound size={20} color={colors.primary} />} />
        <ListItem
          title="সাপোর্টে ফোন করুন"
          subtitle="পাসওয়ার্ড ভুলে গেলে"
          icon={<Phone size={20} color={colors.primary} />}
        />
        <ListItem title="অ্যাপ সম্পর্কে" icon={<Info size={20} color={colors.primary} />} />
      </Card>
      <SignOutButton />
    </Screen>
  );
}
