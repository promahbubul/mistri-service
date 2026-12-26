import { isStaff } from '@/contracts';
import { Redirect } from 'expo-router';

import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { isJustRegistered } from '@/features/auth/just-registered';
import { useOnboardingSeen } from '@/features/onboarding/seen';
import { useSession } from '@/lib/session';

/** App start: login, the forced password change, or the home tab of the signed-in role. */
export default function Index() {
  const { status, role, user, retry } = useSession();
  const onboardingSeen = useOnboardingSeen();

  // Still checking the saved session or the welcome-slides flag: the splash screen is showing.
  if (status === 'loading' || onboardingSeen === null) return null;
  if (status === 'offline') {
    return (
      <Screen scroll={false} edges={['top', 'bottom']}>
        <ErrorState
          offline
          message="সার্ভারে পৌঁছানো যাচ্ছে না। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।"
          onRetry={retry}
        />
      </Screen>
    );
  }
  if (user?.mustChangePassword) return <Redirect href="/change-password" />;
  if (role === 'CUSTOMER') return <Redirect href={isJustRegistered() ? '/welcome' : '/home'} />;
  if (role === 'WORKER') return <Redirect href="/dashboard" />;
  if (isStaff(role)) return <Redirect href="/admin" />;
  if (!onboardingSeen) return <Redirect href="/onboarding" />;
  return <Redirect href="/login" />;
}
