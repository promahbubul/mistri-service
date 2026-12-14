import { useLocalSearchParams } from 'expo-router';

import { ComplaintFormView } from '@/features/complaints/components/complaint-form-view';

export default function NewComplaintScreen() {
  const { booking } = useLocalSearchParams<{ booking?: string }>();
  return <ComplaintFormView bookingId={booking} />;
}
