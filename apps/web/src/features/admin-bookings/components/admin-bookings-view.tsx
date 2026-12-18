'use client';

import { BOOKING_STATUSES, BOOKING_STATUS_LABELS, type BookingStatus } from '@/contracts';
import { CalendarSearch } from 'lucide-react';
import { useState } from 'react';

import { Pagination } from '@/components/data-table/pagination';
import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { FilterBar, StatusTabs } from '@/components/data-table/filter-bar';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { SearchBox } from '@/components/form/search-box';
import { DatePicker } from '@/components/ui/date-picker';
import { DetailDialog, detailHref } from '@/components/ui/detail-dialog';
import { searchText } from '@/features/admin-workers/actions';
import { BookingCard } from '@/features/bookings/components/booking-list';
import { toApiError } from '@/lib/api-error';
import { usePageSize, usePager } from '@/lib/pagination';

import { useAdminBookings } from '../hooks';

import { AdminBookingDetail } from './admin-booking-detail';
import { bookingColumns } from './booking-columns';

/** The admin's "বুকিং": opens on the bookings that still need a worker. */
export function AdminBookingsView() {
  const [status, setStatus] = useState<BookingStatus | undefined>('PENDING');
  const [day, setDay] = useState('');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState<string>();
  const [pageSize, setPageSize] = usePageSize();
  const list = useAdminBookings({ status, day, q }, pageSize);
  const pager = usePager(list, [{ status, day, q }, pageSize]);
  const bookings = pager.rows;

  const search = (next: string | undefined) => {
    setQ(next);
    // Someone looking for one booking does not know its status or day.
    if (next) {
      setStatus(undefined);
      setDay('');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <DetailDialog title="বুকিংয়ের বিস্তারিত" pageHref={(id) => `/admin/bookings/${id}`}>
        {(id) => <AdminBookingDetail key={id} id={id} inDialog />}
      </DetailDialog>
      <StatusTabs
        label="কোন বুকিং দেখবেন"
        value={status}
        options={BOOKING_STATUSES.map((value) => [value, BOOKING_STATUS_LABELS[value]] as const)}
        onChange={setStatus}
      />
      <FilterBar
        onClear={
          q || day
            ? () => {
                setTyped('');
                setQ(undefined);
                setDay('');
              }
            : undefined
        }
      >
        <SearchBox
          label="বুকিং নম্বর বা গ্রাহকের ফোন দিয়ে খুঁজুন"
          placeholder="বুকিং নম্বর বা গ্রাহকের ফোন"
          maxLength={50}
          normalize={searchText}
          value={typed}
          onValueChange={setTyped}
          onSearch={search}
        />
        <DatePicker
          id="booking-day"
          aria-label="কাজের দিন"
          className="w-full sm:w-56"
          placeholder="কাজের দিন: যেকোনো"
          value={day}
          onChange={setDay}
        />
      </FilterBar>

      {list.isPending ? (
        <DataTableSkeleton />
      ) : list.isError && bookings.length === 0 ? (
        <ErrorState
          message={toApiError(list.error).message}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarSearch}
          title={
            q || day
              ? 'কোনো বুকিং পাওয়া যায়নি'
              : status === 'PENDING'
                ? 'মিস্ত্রীর অপেক্ষায় কোনো বুকিং নেই'
                : 'এই তালিকায় কোনো বুকিং নেই'
          }
          description={q || day ? 'নম্বর বা দিন মিলিয়ে দেখুন, কিংবা "সব" বেছে খুঁজুন।' : undefined}
        />
      ) : (
        <>
          <DataTable
            label="বুকিং"
            data={bookings}
            columns={bookingColumns}
            getRowId={(booking) => booking.id}
            rowHref={(booking) => detailHref('/admin/bookings', booking.id)}
            renderCard={(booking) => (
              <BookingCard
                booking={booking}
                person={booking.worker?.name ?? null}
                href={detailHref('/admin/bookings', booking.id)}
              />
            )}
          />
          <Pagination pager={pager} pageSize={pageSize} onPageSizeChange={setPageSize} />
        </>
      )}
    </div>
  );
}
