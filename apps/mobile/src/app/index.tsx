import { Redirect } from 'expo-router';

import { useSession } from '@/lib/session';

/** App start: login, or the home tab of the signed-in role. */
export default function Index() {
  const { role } = useSession();
  if (role === 'CUSTOMER') return <Redirect href="/home" />;
  if (role === 'WORKER') return <Redirect href="/dashboard" />;
  return <Redirect href="/login" />;
}
