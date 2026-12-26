import { router } from 'expo-router';
import { HardHat, Search } from 'lucide-react-native';

import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme';

import { clearJustRegistered } from '../just-registered';

/** Asked once after registering: book a worker (home) or apply to work as one. */
export function WelcomeChoice() {
  const go = (href: '/home' | '/worker-apply') => {
    clearJustRegistered();
    router.replace(href);
  };

  return (
    <>
      <Text variant="title" accessibilityRole="header">
        আপনি কী করতে চান?
      </Text>
      <Card>
        <ListItem
          title="মিস্ত্রী বুক করবো"
          subtitle="যাচাই করা মিস্ত্রী খুঁজে কাজ করান"
          icon={<Search size={22} color={colors.primary} />}
          onPress={() => go('/home')}
        />
        <ListItem
          title="মিস্ত্রী হিসেবে কাজ করবো"
          subtitle="NID দিয়ে আবেদন করুন"
          icon={<HardHat size={22} color={colors.action} />}
          onPress={() => go('/worker-apply')}
        />
      </Card>
    </>
  );
}
