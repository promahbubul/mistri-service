import { router } from 'expo-router';
import { CalendarX2, History } from 'lucide-react-native';

import { BookingListView } from '@/features/bookings/components/booking-list-view';

export default function CustomerBookingsScreen() {
  return (
    <BookingListView
      title="আমার বুকিং"
      personOf={(booking) => booking.worker?.name ?? null}
      empty={{
        active: {
          icon: CalendarX2,
          title: 'এখন কোনো চলমান বুকিং নেই',
          description: 'মিস্ত্রী বুক করলে এখানে তার অবস্থা দেখতে পাবেন।',
          actionLabel: 'মিস্ত্রী বুক করুন',
          onAction: () => router.push('/book'),
        },
        past: {
          icon: History,
          title: 'আগের কোনো বুকিং নেই',
          description: 'শেষ হওয়া বা বাতিল হওয়া বুকিং এখানে থাকবে।',
        },
      }}
    />
  );
}
