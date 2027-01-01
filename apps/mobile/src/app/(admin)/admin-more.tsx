import { canOpenAdminSection } from '@/contracts';
import { router } from 'expo-router';
import {
  FileSpreadsheet,
  HandCoins,
  History,
  Inbox,
  KeyRound,
  MapPinned,
  MessageSquareText,
  MessageSquareWarning,
  Package,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react-native';

import { AccountCard } from '@/components/account-card';
import { SignOutButton } from '@/components/sign-out-button';
import { Card } from '@/components/ui/card';
import { ListItem } from '@/components/ui/list-item';
import { Screen } from '@/components/ui/screen';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

/** The rest of the staff's work, and the account. A manager does not see the money and system screens. */
export default function AdminMoreScreen() {
  const { role } = useSession();
  const admin = canOpenAdminSection(role, 'settings');
  return (
    <Screen title="আরও">
      <AccountCard />
      <Card>
        <ListItem
          title="গ্রাহক"
          subtitle="খোঁজা, তথ্য বদলানো, পাসওয়ার্ড রিসেট"
          icon={<Users size={20} color={colors.primary} />}
          onPress={() => router.push('/admin-customers')}
        />
      </Card>
      <Card>
        {admin ? (
          <>
            <ListItem
              title="পরিশোধ যাচাই"
              subtitle="মিস্ত্রীর পাঠানো কমিশনের টাকা"
              icon={<ReceiptText size={20} color={colors.primary} />}
              onPress={() => router.push('/admin-settlements')}
            />
            <ListItem
              title="কমিশন"
              subtitle="বকেয়া, পরিশোধিত, মওকুফ"
              icon={<HandCoins size={20} color={colors.primary} />}
              onPress={() => router.push('/admin-commissions')}
            />
          </>
        ) : null}
        <ListItem
          title="অভিযোগ"
          icon={<MessageSquareWarning size={20} color={colors.primary} />}
          onPress={() => router.push('/admin-complaints')}
        />
        <ListItem
          title="যোগাযোগের বার্তা"
          subtitle="ওয়েবসাইটের যোগাযোগ ফর্ম থেকে"
          icon={<Inbox size={20} color={colors.primary} />}
          onPress={() => router.push('/admin-contact-messages')}
        />
      </Card>
      <Card>
        <ListItem
          title="অর্ডার"
          subtitle="শপের অর্ডার আর টাকা যাচাই"
          icon={<ShoppingBag size={20} color={colors.primary} />}
          onPress={() => router.push('/admin-orders')}
        />
        <ListItem
          title="পণ্য"
          subtitle="শপের পণ্য, দাম আর স্টক"
          icon={<Package size={20} color={colors.primary} />}
          onPress={() => router.push('/admin-products')}
        />
        <ListItem
          title="দোকান"
          subtitle="পণ্য কোন দোকানের, নিজের আর অন্যদের"
          icon={<Store size={20} color={colors.primary} />}
          onPress={() => router.push('/admin-stores')}
        />
        {canOpenAdminSection(role, 'store-sales') ? (
          <ListItem
            title="বিক্রি ও লাভ"
            subtitle="দোকান আর পণ্য অনুযায়ী বিক্রি, লাভ, পাওনা"
            icon={<TrendingUp size={20} color={colors.primary} />}
            onPress={() => router.push('/admin-store-sales')}
          />
        ) : null}
      </Card>
      <Card>
        <ListItem
          title="বিভাগ ও এলাকা"
          subtitle="কাজের বিভাগ, কমিশনের হার, এলাকা"
          icon={<MapPinned size={20} color={colors.primary} />}
          onPress={() => router.push('/admin-catalog')}
        />
        {admin ? (
          <>
            <ListItem
              title="রিপোর্ট"
              subtitle="বুকিং, কমিশন, মিস্ত্রী, আয়ের Excel ফাইল"
              icon={<FileSpreadsheet size={20} color={colors.primary} />}
              onPress={() => router.push('/admin-reports')}
            />
            <ListItem
              title="সেটিংস"
              subtitle="কমিশন, অ্যাকাউন্ট, ডেলিভারি, সাপোর্ট নম্বর, সাইন-আপের সীমা"
              icon={<Settings size={20} color={colors.primary} />}
              onPress={() => router.push('/admin-settings')}
            />
            <ListItem
              title="স্টাফ"
              subtitle="কে কোন রোলে কাজ করেন"
              icon={<ShieldCheck size={20} color={colors.primary} />}
              onPress={() => router.push('/admin-staff')}
            />
            <ListItem
              title="SMS"
              subtitle="ব্যালেন্স, API key, টেস্ট SMS"
              icon={<MessageSquareText size={20} color={colors.primary} />}
              onPress={() => router.push('/admin-sms')}
            />
            <ListItem
              title="অডিট লগ"
              subtitle="কে কখন কী বদলেছে"
              icon={<History size={20} color={colors.primary} />}
              onPress={() => router.push('/admin-audit')}
            />
          </>
        ) : null}
      </Card>
      <Card>
        <ListItem
          title="পাসওয়ার্ড বদলান"
          icon={<KeyRound size={20} color={colors.primary} />}
          onPress={() => router.push('/change-password')}
        />
      </Card>
      <SignOutButton />
    </Screen>
  );
}
