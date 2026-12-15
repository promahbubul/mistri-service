'use client';

import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import type { BookingActionBody } from '@/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminCommissionQueryKeys } from '@/features/admin-commissions/hooks';
import { adminComplaintQueryKeys } from '@/features/admin-complaints/hooks';
import { bookingsApi } from '@/features/bookings/api';
import { bookingQueryKeys, useBookingChanged } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';

import type { AdminFormAction } from './actions';
import { adminBookingsApi, type AdminBookingFilter } from './api';

const queryKeys = {
  /** Under the booking lists, so every booking change refreshes it too. */
  list: ({ status, day, q }: AdminBookingFilter) =>
    [...bookingQueryKeys.lists, 'admin', status ?? 'ALL', day, q ?? ''] as const,
  candidates: ['bookings', 'candidates'] as const,
};

/** One filter of the admin's "বুকিং"; "পরের" loads the next page. */
export function useAdminBookings(filter: AdminBookingFilter, pageSize = DEFAULT_PAGE_SIZE) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.list(filter), pageSize],
    queryFn: ({ pageParam }) => adminBookingsApi.list(filter, pageParam, pageSize),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

export function useAssignCandidates(bookingId: string, includeOtherAreas: boolean) {
  return useQuery({
    queryKey: [...queryKeys.candidates, bookingId, includeOtherAreas],
    queryFn: () => adminBookingsApi.candidates(bookingId, includeOtherAreas),
    // Who is free changes with every booking: look again each time the list is opened.
    staleTime: 0,
  });
}

type AdminActionRequest =
  | { action: 'ASSIGN'; body: BookingActionBody<'ASSIGN'> }
  | { action: AdminFormAction; body: BookingActionBody<AdminFormAction> };

/** Any admin action on one booking. */
export function useAdminBookingAction(bookingId: string) {
  const queryClient = useQueryClient();
  const changed = useBookingChanged();
  const refreshCandidates = () =>
    void queryClient.invalidateQueries({ queryKey: queryKeys.candidates });
  return useMutation({
    mutationFn: ({ action, body }: AdminActionRequest) =>
      bookingsApi.act<AdminActionRequest['action']>(bookingId, action, body),
    onSuccess: (booking) => {
      changed(booking);
      refreshCandidates();
      // Settling a dispute closes its complaint.
      void queryClient.invalidateQueries({ queryKey: adminComplaintQueryKeys.all });
      // CONFIRM and RESOLVE create the worker's commission.
      if (booking.status === 'CONFIRMED') {
        void queryClient.invalidateQueries({ queryKey: adminCommissionQueryKeys.all });
      }
    },
    onError: (error) => {
      const { code } = toApiError(error);
      // Someone else was faster: show the booking as it is now.
      if (code === 'BOOKING_STATUS_CONFLICT') {
        void queryClient.invalidateQueries({ queryKey: bookingQueryKeys.detail(bookingId) });
        void queryClient.invalidateQueries({ queryKey: bookingQueryKeys.lists });
      }
      // The worker got another job or was suspended meanwhile.
      if (code === 'WORKER_SCHEDULE_CLASH' || code === 'VALIDATION_ERROR') refreshCandidates();
    },
  });
}
