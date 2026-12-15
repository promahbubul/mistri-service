import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
  dhakaDateOf,
  type BookingStatus,
} from '@/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';
import { useState } from 'react';

import { AdminFilterSheet, AdminList } from '@/components/admin-list';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { BookingCard } from '@/features/bookings/components/booking-card';
import { searchText } from '@/lib/search';

import { useAdminBookings } from '../hooks';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The days the admin asks about most; any other day is rare on a phone. */
function dayOptions(): readonly (readonly [string, string])[] {
  const now = Date.now();
  return [
    ['', 'সব দিন'],
    [dhakaDateOf(new Date(now)), 'আজ'],
    [dhakaDateOf(new Date(now + DAY_MS)), 'আগামীকাল'],
    [dhakaDateOf(new Date(now - DAY_MS)), 'গতকাল'],
  ];
}

const isStatus = (value: string | undefined): value is BookingStatus =>
  BOOKING_STATUSES.some((status) => status === value);

/**
 * Every booking, newest first. Status and day live in the address, so a dashboard number can
 * open the list already filtered.
 */
export function AdminBookingListView() {
  const params = useLocalSearchParams<{ status?: string; day?: string }>();
  const status = isStatus(params.status) ? params.status : undefined;
  const day = params.day ?? '';
  const [q, setQ] = useState<string | undefined>(undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAdminBookings({ status, day, q });
  const days = dayOptions();
  const dayLabel = days.find(([value]) => value === day)?.[1] ?? day;
  const filterCount = Number(status !== undefined) + Number(day !== '');

  const resetFilters = () => router.setParams({ status: undefined, day: undefined });

  return (
    <AdminList
      title="বুকিং"
      list={list}
      keyOf={(booking) => booking.id}
      renderItem={(booking) => (
        <BookingCard booking={booking} person={booking.worker?.name ?? null} />
      )}
      search={{
        value: q,
        onSearch: (typed) => setQ(searchText(typed)),
        placeholder: 'বুকিং নম্বর বা গ্রাহকের ফোন',
        maxLength: 20,
      }}
      filter={{ count: filterCount, onOpen: () => setSheetOpen(true) }}
      summary={
        filterCount > 0
          ? [status ? BOOKING_STATUS_LABELS[status] : null, day ? dayLabel : null]
              .filter(Boolean)
              .join(' · ')
          : undefined
      }
      onClear={() => {
        resetFilters();
        setQ(undefined);
      }}
      filtered={filterCount > 0 || q !== undefined}
      empty={{
        icon: ClipboardList,
        title: 'এখনো কোনো বুকিং নেই',
        description: 'গ্রাহক বুক করলে এখানে দেখা যাবে।',
      }}
      overlay={
        <AdminFilterSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onReset={resetFilters}
          active={filterCount > 0}
        >
          <SheetSection title="অবস্থা">
            <OptionRow
              label="সব"
              selected={status === undefined}
              onPress={() => router.setParams({ status: undefined })}
            />
            {BOOKING_STATUSES.map((value) => (
              <OptionRow
                key={value}
                label={BOOKING_STATUS_LABELS[value]}
                selected={status === value}
                onPress={() => router.setParams({ status: value })}
              />
            ))}
          </SheetSection>
          <SheetSection title="কাজের দিন">
            {days.map(([value, label]) => (
              <OptionRow
                key={label}
                label={label}
                selected={day === value}
                onPress={() => router.setParams({ day: value || undefined })}
              />
            ))}
          </SheetSection>
        </AdminFilterSheet>
      }
    />
  );
}
