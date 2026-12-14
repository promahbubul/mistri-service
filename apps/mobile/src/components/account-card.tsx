import { formatPhoneLocal, toBanglaDigits } from '@/contracts';
import { router } from 'expo-router';

import { useSession } from '@/lib/session';
import { Avatar } from './ui/avatar';
import { Card } from './ui/card';
import { ListItem } from './ui/list-item';

/** Who is signed in, at the top of the profile tab; opens the photo and name. */
export function AccountCard() {
  const { user } = useSession();
  if (!user) return null;
  return (
    <Card>
      <ListItem
        title={user.name ?? 'নাম দেওয়া হয়নি'}
        subtitle={toBanglaDigits(formatPhoneLocal(user.phone))}
        icon={<Avatar uri={user.avatarUrl} name={user.name ?? ''} size={40} />}
        onPress={() => router.push('/account')}
      />
    </Card>
  );
}
