import { BriefcaseBusiness } from 'lucide-react-native';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';

/** Placeholder: assigned jobs (with loading and error states) come with Phase E. */
export default function WorkerJobsScreen() {
  return (
    <Screen title="আমার কাজ">
      <Card>
        <EmptyState
          icon={BriefcaseBusiness}
          title="এখনো কোনো কাজ নেই"
          description="অ্যাডমিন আপনাকে কাজ দিলে এখানে দেখতে পাবেন।"
        />
      </Card>
    </Screen>
  );
}
