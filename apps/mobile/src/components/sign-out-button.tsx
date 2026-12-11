import { LogOut } from 'lucide-react-native';
import { Alert, Platform } from 'react-native';

import { useSession } from '@/lib/session';
import { colors } from '@/theme';

import { Button } from './ui/button';

export function SignOutButton() {
  const { signOut } = useSession();
  const confirm = () => {
    // react-native-web has no Alert dialog: sign out straight away there.
    if (Platform.OS === 'web') {
      void signOut();
      return;
    }
    Alert.alert('লগ আউট', 'এই ফোন থেকে লগ আউট করবেন?', [
      { text: 'না', style: 'cancel' },
      { text: 'লগ আউট', style: 'destructive', onPress: () => void signOut() },
    ]);
  };
  return (
    <Button
      title="লগ আউট"
      variant="outline"
      fullWidth
      icon={<LogOut size={18} color={colors.danger} />}
      onPress={confirm}
    />
  );
}
