import { router } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { callSupport, SUPPORT_SOON_MESSAGE, supportPhoneLabel } from '@/lib/support';
import { colors, spacing } from '@/theme';

const STEPS = [
  'যে নম্বরে অ্যাকাউন্ট খুলেছেন, সেই নম্বর থেকে সাপোর্টে কল করুন।',
  'যাচাইয়ের পর আপনাকে একটি অস্থায়ী পাসওয়ার্ড দেওয়া হবে।',
  'সেটা দিয়ে লগইন করলে নতুন পাসওয়ার্ড বানাতে বলা হবে।',
];

/** No self-service reset: support checks who is calling and the admin sets a temporary password. */
export default function ForgotPasswordScreen() {
  return (
    <Screen title="পাসওয়ার্ড ভুলে গেছেন?" edges={['top', 'bottom']}>
      <Card>
        {STEPS.map((step, index) => (
          <View key={step} style={styles.step}>
            <Text weight="semibold" color="primary">
              {['১', '২', '৩'][index]}.
            </Text>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </Card>
      {supportPhoneLabel ? (
        <Button
          title={`সাপোর্টে কল করুন: ${supportPhoneLabel}`}
          variant="action"
          fullWidth
          icon={<Phone size={18} color={colors.actionForeground} />}
          onPress={callSupport}
        />
      ) : (
        <Text color="textMuted">{SUPPORT_SOON_MESSAGE}</Text>
      )}
      <Button
        title="লগইনে ফিরে যান"
        variant="ghost"
        fullWidth
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: spacing.sm },
  stepText: { flex: 1 },
});
