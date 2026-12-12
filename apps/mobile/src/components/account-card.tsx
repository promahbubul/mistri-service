import { formatPhoneLocal, toBanglaDigits } from '@mistri/shared';
import { UserRound } from 'lucide-react-native';

import { useSession } from '@/lib/session';
import { colors } from '@/theme';

import { Card } from './ui/card';
import { ListItem } from './ui/list-item';

/** Who is signed in, at the top of the profile tab. */
export function AccountCard() {
  const { user } = useSession();
  if (!user) return null;
  return (
    <Card>
      <ListItem
        title={user.name ?? 'নাম দেওয়া হয়নি'}
        subtitle={toBanglaDigits(formatPhoneLocal(user.phone))}
        icon={<UserRound size={20} color={colors.primary} />}
      />
    </Card>
  );
}
