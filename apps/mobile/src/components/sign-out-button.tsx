import { LogOut } from 'lucide-react-native';

import { useSession } from '@/lib/session';
import { colors } from '@/theme';

import { Button } from './ui/button';

export function SignOutButton() {
  const { signOut } = useSession();
  return (
    <Button
      title="লগ আউট"
      variant="outline"
      fullWidth
      icon={<LogOut size={18} color={colors.danger} />}
      onPress={signOut}
    />
  );
}
