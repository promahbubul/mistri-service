import { CalendarX2 } from 'lucide-react-native';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';

/** Placeholder: the real list (with loading and error states) comes with Phase E. */
export default function CustomerBookingsScreen() {
  return (
    <Screen title="আমার বুকিং">
      <Card>
        <EmptyState
          icon={CalendarX2}
          title="এখনো কোনো বুকিং নেই"
          description="মিস্ত্রী বুক করলে এখানে তার অবস্থা দেখতে পাবেন।"
        />
      </Card>
    </Screen>
  );
}
