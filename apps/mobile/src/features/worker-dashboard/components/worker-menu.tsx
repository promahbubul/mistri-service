import { formatTaka, toBanglaDigits, type WorkerDashboard } from '@mistri/shared';
import { router, type Href } from 'expo-router';
import {
  Bell,
  BriefcaseBusiness,
  CalendarCheck,
  ClipboardList,
  ReceiptText,
  Settings,
  ShoppingBag,
  Star,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme';

interface MenuItem {
  title: string;
  icon: LucideIcon;
  /** Missing until that screen is built: the row shows "শীঘ্রই" instead of an arrow. */
  href?: Href;
}

/** "আমার মেনু": the nine items from the screenshot in the same order, and the shop. */
const MENU: readonly MenuItem[] = [
  { title: 'আমার প্রোফাইল', icon: UserRound, href: '/worker-profile' },
  { title: 'আমার দক্ষতা ও কাজের ছবি', icon: BriefcaseBusiness, href: '/my-work' },
  { title: 'নতুন বুকিং', icon: CalendarCheck, href: '/jobs' },
  { title: 'কাজের ইতিহাস', icon: ClipboardList },
  { title: 'আয় ও পেমেন্ট হিসাব', icon: Wallet, href: '/earnings' },
  { title: 'কমিশন ও বকেয়া', icon: ReceiptText, href: '/commissions' },
  { title: 'গ্রাহকের রেটিং', icon: Star },
  { title: 'নোটিফিকেশন', icon: Bell },
  { title: 'শপ', icon: ShoppingBag, href: '/shop' },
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
            icon={<Icon size={20} color={href ? colors.primary : colors.textMuted} />}
            trailing={
              href ? undefined : (
                <View style={styles.soon}>
                  <Badge label="শীঘ্রই" />
                </View>
              )
            }
            onPress={href ? () => router.push(href) : undefined}
          />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  soon: { alignSelf: 'center' },
});
