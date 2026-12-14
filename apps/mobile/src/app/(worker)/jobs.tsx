import { BriefcaseBusiness, History } from 'lucide-react-native';

import { BookingListView } from '@/features/bookings/components/booking-list-view';
import { images } from '@/theme/images';

/** Jobs the admin gave this worker; the same list and detail screens as the customer's. */
export default function WorkerJobsScreen() {
  return (
    <BookingListView
      title="আমার কাজ"
      empty={{
        active: {
          icon: BriefcaseBusiness,
          illustration: images.empty.jobs,
          title: 'এখন কোনো কাজ নেই',
          description: 'অ্যাডমিন আপনাকে কাজ দিলে এখানে দেখতে পাবেন। অনলাইন থাকলে বেশি কাজ পাবেন।',
        },
        past: {
          icon: History,
          illustration: images.empty.jobs,
          title: 'আগের কোনো কাজ নেই',
          description: 'শেষ হওয়া বা বাতিল হওয়া কাজ এখানে থাকবে।',
        },
      }}
    />
  );
}
