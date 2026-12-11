import { Wrench } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useSession } from '@/lib/session';
import { colors, radius, spacing } from '@/theme';

/** Placeholder until K3 (phone + password login). */
export default function LoginScreen() {
  const { signInAs } = useSession();

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <Wrench size={28} color={colors.primaryForeground} />
        </View>
        <Text variant="title" color="primary">
          মিস্ত্রী ২৪/৭
        </Text>
        <Text color="textMuted">যাচাই করা মিস্ত্রী, ঘরে বসেই</Text>
      </View>

      <Card>
        <Text variant="heading">লগইন</Text>
        <Text color="textMuted">ফোন নম্বর আর পাসওয়ার্ড দিয়ে লগইন এখানে আসবে (K3)।</Text>
      </Card>

      {__DEV__ ? (
        <Card>
          <Text variant="label" color="textMuted">
            ডেভেলপমেন্টের জন্য: লগইন ছাড়াই দেখুন
          </Text>
          <Button title="গ্রাহক হিসেবে দেখুন" fullWidth onPress={() => signInAs('CUSTOMER')} />
          <Button
            title="মিস্ত্রী হিসেবে দেখুন"
            variant="outline"
            fullWidth
            onPress={() => signInAs('WORKER')}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl },
  logo: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
});
