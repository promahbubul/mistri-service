import { useLocalSearchParams } from 'expo-router';

import { BookingFormView } from '@/features/bookings/components/booking-form-view';

const toId = (value: string | undefined) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
};

/** /book?skill=1&area=2&worker=<id>: every part is optional. */
export default function BookScreen() {
  const params = useLocalSearchParams<{ skill?: string; area?: string; worker?: string }>();
  return (
    <BookingFormView
      start={{
        skillId: toId(params.skill),
        areaId: toId(params.area),
        workerId: params.worker || undefined,
      }}
    />
  );
}
