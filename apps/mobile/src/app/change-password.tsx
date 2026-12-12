import { router } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { ChangePasswordForm } from '@/features/auth/components/change-password-form';
import { useSession } from '@/lib/session';

/**
 * Opened from the profile, or forced after an admin reset (mustChangePassword): then there is
 * no way back until a new password is set, except signing out.
 */
export default function ChangePasswordScreen() {
  const { user, signOut } = useSession();
  const forced = user?.mustChangePassword ?? false;

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen title="পাসওয়ার্ড বদলান" edges={['top', 'bottom']}>
      <Card>
        <Text color="textMuted">
          {forced
            ? 'আপনার পাসওয়ার্ড নতুন করে দেওয়া হয়েছে। চালিয়ে যেতে নিজের একটি পাসওয়ার্ড বানান।'
            : 'নতুন পাসওয়ার্ড দিলে অন্য সব ফোন থেকে লগআউট হয়ে যাবে।'}
        </Text>
        <ChangePasswordForm onDone={forced ? () => router.replace('/') : leave} />
      </Card>
      {forced ? (
        <Button title="লগ আউট" variant="ghost" fullWidth onPress={signOut} />
      ) : (
        <Button title="বাতিল" variant="ghost" fullWidth onPress={leave} />
      )}
    </Screen>
  );
}
