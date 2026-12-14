import { toBanglaDigits } from '@/contracts';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import {
  FileText,
  Info,
  KeyRound,
  MessageSquareWarning,
  Phone,
  ShieldCheck,
} from 'lucide-react-native';

import { openSitePage } from '@/lib/site';
import { callSupport } from '@/lib/support';
import { colors } from '@/theme';

import { Card } from './ui/card';
import { ListItem } from './ui/list-item';

const version = Constants.expoConfig?.version;

/** "নিরাপত্তা ও সাহায্য" at the end of the profile tab, the same for both roles. */
export function HelpCard() {
  return (
    <Card>
      <ListItem
        title="পাসওয়ার্ড বদলান"
        icon={<KeyRound size={20} color={colors.primary} />}
        onPress={() => router.push('/change-password')}
      />
      <ListItem
        title="অভিযোগ"
        subtitle="সমস্যা জানান, আগেরগুলোর উত্তর দেখুন"
        icon={<MessageSquareWarning size={20} color={colors.primary} />}
        onPress={() => router.push('/complaints')}
      />
      <ListItem
        title="সাপোর্টে ফোন করুন"
        subtitle="পাসওয়ার্ড ভুলে গেলে"
        icon={<Phone size={20} color={colors.primary} />}
        onPress={callSupport}
      />
      <ListItem
        title="গোপনীয়তা নীতি"
        icon={<ShieldCheck size={20} color={colors.primary} />}
        onPress={() => openSitePage('/privacy')}
      />
      <ListItem
        title="ব্যবহারের শর্ত"
        icon={<FileText size={20} color={colors.primary} />}
        onPress={() => openSitePage('/terms')}
      />
      <ListItem
        title="মিস্ত্রী ২৪/৭ অ্যাপ"
        subtitle={version ? `সংস্করণ ${toBanglaDigits(version)}` : undefined}
        icon={<Info size={20} color={colors.primary} />}
      />
    </Card>
  );
}
