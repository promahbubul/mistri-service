import type { MyWorkerProfile } from '@/contracts';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Clock, ShieldAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { callSupport } from '@/lib/support';
import { colors, spacing } from '@/theme';
import { images } from '@/theme/images';

const NOTICES: Record<
  Exclude<MyWorkerProfile['status'], 'APPROVED'>,
  { title: string; body: string }
> = {
  PENDING_VERIFICATION: {
    title: 'আপনার আবেদন যাচাই হচ্ছে',
    body: 'অ্যাডমিন আপনার NID আর তথ্য দেখে অনুমোদন দিলে এখানে কাজ, আয় আর কমিশনের হিসাব দেখা যাবে।',
  },
  REJECTED: {
    title: 'আপনার আবেদন গ্রহণ করা হয়নি',
    body: 'নিচের কারণ দেখে তথ্য ঠিক করে আবার আবেদন করতে পারবেন।',
  },
  SUSPENDED: {
    title: 'অ্যাকাউন্ট সাময়িক নিষ্ক্রিয়',
    body: 'এই সময়ে নতুন কাজ আসবে না। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।',
  },
  BLOCKED: {
    title: 'অ্যাকাউন্ট ব্লক করা হয়েছে',
    body: 'বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।',
  },
};

/** Shown instead of the numbers until the worker is approved (the API refuses the dashboard). */
export function StatusNotice({ profile }: { profile: MyWorkerProfile }) {
  if (profile.status === 'APPROVED') return null;
  const notice = NOTICES[profile.status];
  const waiting = profile.status === 'PENDING_VERIFICATION';
  const picture = waiting
    ? images.status.applicationPending
    : profile.status === 'REJECTED'
      ? images.status.applicationNeedsUpdate
      : null;
  return (
    <Card>
      {picture ? (
        <Image
          source={picture}
          style={styles.picture}
          contentFit="contain"
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      ) : null}
      <View style={styles.title}>
        {waiting ? (
          <Clock size={22} color={colors.action} />
        ) : (
          <ShieldAlert size={22} color={colors.danger} />
        )}
        <Text variant="heading" style={styles.flex}>
          {notice.title}
        </Text>
      </View>
      <Text color="textMuted">{notice.body}</Text>
      {profile.status === 'REJECTED' && profile.rejectionReason ? (
        <Text>কারণ: {profile.rejectionReason}</Text>
      ) : null}
      {profile.status === 'REJECTED' ? (
        <Button
          title="তথ্য ঠিক করে আবার আবেদন করুন"
          variant="action"
          fullWidth
          onPress={() => router.push('/worker-apply')}
        />
      ) : null}
      {waiting ? null : (
        <Button
          title="সাপোর্টে ফোন করুন"
          variant="outline"
          fullWidth
          onPress={() => void callSupport()}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  picture: { width: 140, height: 140, alignSelf: 'center' },
});
