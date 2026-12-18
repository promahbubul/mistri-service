import { formatPhoneLocal, passwordSchema } from '@/contracts';
import { KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import { useResetPassword } from '../hooks';

/**
 * For someone who called support about a forgotten password. The temporary password lives only in
 * this component and goes away with it.
 */
export function ResetPasswordCard({
  userId,
  name,
  phone,
}: {
  /** The account, not the worker. */
  userId: string;
  name: string | null;
  /** The account's own number, to compare with the caller's. */
  phone: string | null;
}) {
  const reset = useResetPassword();
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  // Typed by the staff member; empty means "make one up".
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string | undefined>();

  const cancel = () => {
    setAsking(false);
    setTyped('');
    setTypedError(undefined);
    reset.reset();
  };

  const submit = () => {
    let newPassword: string | undefined;
    if (typed !== '') {
      const parsed = passwordSchema.safeParse(typed);
      if (!parsed.success) {
        setTypedError(parsed.error.issues[0]?.message ?? 'পাসওয়ার্ড ঠিক নেই');
        return;
      }
      newPassword = parsed.data;
    }
    setTypedError(undefined);
    reset.mutate(
      { userId, newPassword },
      {
        onSuccess: (next) => {
          setPassword(next);
          setAsking(false);
          setTyped('');
          reset.reset();
        },
      },
    );
  };

  return (
    <Card>
      <View style={styles.title}>
        <KeyRound size={20} color={colors.primary} />
        <Text variant="heading">পাসওয়ার্ড রিসেট</Text>
      </View>
      {password ? (
        <>
          <View style={styles.password}>
            <Text variant="caption" color="textMuted">
              নতুন পাসওয়ার্ড
            </Text>
            <Text variant="title" selectable style={styles.mono}>
              {password}
            </Text>
          </View>
          <Text color="textMuted">
            এটা একবারই দেখা যাবে। {name || 'ইউজার'}-কে ফোনে বলে দিন, ছোট আর বড় হাতের অক্ষর আলাদা করে।
            এটা দিয়ে লগইন করলে নতুন পাসওয়ার্ড বানাতে হবে।
          </Text>
          <Button title="হয়ে গেছে" variant="outline" onPress={() => setPassword(null)} />
        </>
      ) : asking ? (
        <>
          <Text color="textMuted">
            {`কলটা ${phone ? formatPhoneLocal(phone) : 'অ্যাকাউন্টের নিজের'} নম্বর থেকেই এসেছে কি না মিলিয়ে নিন। পুরোনো পাসওয়ার্ড আর চলবে না, সব ফোন ও ব্রাউজার থেকে লগআউট হয়ে যাবে।`}
          </Text>
          <TextField
            label="নতুন পাসওয়ার্ড (ঐচ্ছিক)"
            hint="খালি রাখলে একটা সাময়িক পাসওয়ার্ড বানানো হবে। যেটাই হোক, প্রথম লগইনে বদলাতে হবে।"
            secure
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            value={typed}
            error={typedError}
            editable={!reset.isPending}
            onChangeText={(text) => {
              setTyped(text);
              setTypedError(undefined);
            }}
          />
          <FormError message={reset.isError ? toApiError(reset.error).message : null} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button
                title="ফিরে যান"
                variant="outline"
                fullWidth
                disabled={reset.isPending}
                onPress={cancel}
              />
            </View>
            <View style={styles.flex}>
              <Button
                title="হ্যাঁ, রিসেট করুন"
                variant="danger"
                fullWidth
                loading={reset.isPending}
                onPress={submit}
              />
            </View>
          </View>
        </>
      ) : (
        <>
          <Text color="textMuted">
            পাসওয়ার্ড ভুলে গেলে নতুন পাসওয়ার্ড দিন (নিজে লিখে বা সাময়িক বানিয়ে), তারপর ফোনে বলে দিন।
          </Text>
          <Button title="পাসওয়ার্ড রিসেট করুন" variant="outline" onPress={() => setAsking(true)} />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  password: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  mono: { letterSpacing: 1 },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
