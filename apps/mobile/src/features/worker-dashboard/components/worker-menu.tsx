import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@/contracts';
import { router, type Href } from 'expo-router';
import {
  Bell,
  BriefcaseBusiness,
  CalendarCheck,
  ClipboardList,
  MessageSquareWarning,
  Package,
  ReceiptText,
  Settings,
  ShoppingBag,
  Star,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme';

interface MenuItem {
  title: string;
  icon: LucideIcon;
  href: Href;
}

/** "আমার মেনু": the nine items from the screenshot in the same order, the shop and complaints. */
const MENU: readonly MenuItem[] = [
  { title: 'আমার প্রোফাইল', icon: UserRound, href: '/worker-profile' },
  { title: 'আমার দক্ষতা ও কাজের ছবি', icon: BriefcaseBusiness, href: '/my-work' },
  {
    title: 'নতুন বুকিং',
    icon: CalendarCheck,
    href: { pathname: '/jobs', params: { scope: 'active' } },
  },
  {
    title: 'কাজের ইতিহাস',
    icon: ClipboardList,
    href: { pathname: '/jobs', params: { scope: 'past' } },
  },
  { title: 'আয় ও পেমেন্ট হিসাব', icon: Wallet, href: '/earnings' },
  { title: 'কমিশন ও বকেয়া', icon: ReceiptText, href: '/commissions' },
  { title: 'গ্রাহকের রেটিং', icon: Star, href: '/my-ratings' },
  { title: 'নোটিফিকেশন', icon: Bell, href: '/notifications' },
  { title: 'শপ', icon: ShoppingBag, href: '/shop' },
  { title: 'শপের অর্ডার', icon: Package, href: '/orders' },
  { title: 'অভিযোগ', icon: MessageSquareWarning, href: '/complaints' },
  { title: 'সেটিংস ও সাহায্য', icon: Settings, href: '/worker-profile' },
];

function subtitleFor(title: string, dashboard?: WorkerDashboard): string | undefined {
  if (!dashboard) return undefined;
  if (title === 'নতুন বুকিং' && dashboard.newBookings > 0) {
    return `${toBanglaDigits(dashboard.newBookings)}টি অপেক্ষায়`;
  }
  if (title === 'কমিশন ও বকেয়া' && dashboard.commission.dueTotal > 0) {
    return `${formatTaka(dashboard.commission.dueTotal)} বকেয়া`;
  }
  if (title === 'গ্রাহকের রেটিং' && dashboard.rating.ratingCount > 0) {
    return `★ ${toBanglaDigits(dashboard.rating.avgRating.toFixed(1))} (${toBanglaDigits(dashboard.rating.ratingCount)}টি রেটিং)`;
  }
  return undefined;
}

export function WorkerMenu({ dashboard }: { dashboard?: WorkerDashboard }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        আমার মেনু
      </Text>
      <Card>
        {MENU.map(({ title, icon: Icon, href }) => (
          <ListItem
            key={title}
            title={title}
            subtitle={subtitleFor(title, dashboard)}
            icon={<Icon size={20} color={colors.primary} />}
            onPress={() => router.navigate(href)}
          />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
});
