import { Redirect } from 'expo-router';

import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { useSession } from '@/lib/session';

/** App start: login, the forced password change, or the home tab of the signed-in role. */
export default function Index() {
  const { status, role, user, retry } = useSession();

  // Still checking the saved session: the splash screen is showing.
  if (status === 'loading') return null;
  if (status === 'offline') {
    return (
      <Screen scroll={false} edges={['top', 'bottom']}>
        <ErrorState
          message="সার্ভারে পৌঁছানো যাচ্ছে না। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।"
          onRetry={retry}
        />
      </Screen>
    );
  }
  if (user?.mustChangePassword) return <Redirect href="/change-password" />;
  if (role === 'CUSTOMER') return <Redirect href="/home" />;
  if (role === 'WORKER') return <Redirect href="/dashboard" />;
  return <Redirect href="/login" />;
}
