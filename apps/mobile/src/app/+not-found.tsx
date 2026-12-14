import { router } from 'expo-router';
import { SearchX } from 'lucide-react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';

/** A link to a screen the app does not have. */
export default function NotFoundScreen() {
  return (
    <Screen scroll={false} edges={['top', 'bottom']}>
      <EmptyState
        icon={SearchX}
        title="পাতাটি পাওয়া যায়নি"
        description="লিংকটা ভুল হতে পারে, অথবা পাতাটা সরিয়ে ফেলা হয়েছে।"
        actionLabel="হোমে ফিরুন"
        onAction={() => router.replace('/')}
      />
    </Screen>
  );
}
