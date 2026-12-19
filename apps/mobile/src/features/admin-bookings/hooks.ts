import type { Booking, BookingActionBody, OnBehalfAction } from '@/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { bookingsApi } from '@/features/bookings/api';
import { bookingQueryKeys } from '@/features/bookings/hooks';
import { toApiError } from '@/lib/api-error';

import { isOnBehalf, type AdminFormAction, type AdminFormBody } from './actions';
import { adminBookingsApi, type AdminBookingFilter } from './api';

export const adminQueryKeys = {
  /** Every admin list and number; any admin change refreshes them all. */
  all: ['admin'] as const,
  stats: ['admin', 'stats'] as const,
};

const queryKeys = {
  /** Under the booking lists, so every booking change refreshes it too. */
  list: ({ status, day, q }: AdminBookingFilter) =>
    ['bookings', 'list', 'admin', status ?? 'ALL', day, q ?? ''] as const,
  candidates: ['bookings', 'candidates'] as const,
};

/** One filter of the admin's "বুকিং", the next page as it scrolls. */
export function useAdminBookings(filter: AdminBookingFilter) {
  return useInfiniteQuery({
    queryKey: queryKeys.list(filter),
    queryFn: ({ pageParam }) => adminBookingsApi.list(filter, pageParam),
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
  | { action: AdminFormAction; body: AdminFormBody };

/** The steps with the same route for everyone, not the worker's own. */
type OfficeAction = 'ASSIGN' | Exclude<AdminFormAction, OnBehalfAction>;

/** Any admin action on one booking. */
export function useAdminBookingAction(bookingId: string) {
  const queryClient = useQueryClient();
  const refreshCandidates = () =>
    void queryClient.invalidateQueries({ queryKey: queryKeys.candidates });
  return useMutation({
    mutationFn: ({ action, body }: AdminActionRequest) =>
      action !== 'ASSIGN' && isOnBehalf(action)
        ? adminBookingsApi.actForWorker(bookingId, action, body)
        : bookingsApi.act<OfficeAction>(bookingId, action, body as BookingActionBody<OfficeAction>),
    onSuccess: (booking: Booking) => {
      queryClient.setQueryData(bookingQueryKeys.detail(booking.id), booking);
      void queryClient.invalidateQueries({ queryKey: ['bookings', 'list'] });
      refreshCandidates();
      // Complaints, commissions and the dashboard numbers move with the booking.
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.all });
    },
    onError: (error) => {
      const { code } = toApiError(error);
      // Someone else was faster: show the booking as it is now.
      if (code === 'BOOKING_STATUS_CONFLICT') {
        void queryClient.invalidateQueries({ queryKey: bookingQueryKeys.detail(bookingId) });
        void queryClient.invalidateQueries({ queryKey: ['bookings', 'list'] });
      }
      // The worker got another job or was suspended meanwhile.
      if (code === 'WORKER_SCHEDULE_CLASH' || code === 'VALIDATION_ERROR') refreshCandidates();
    },
  });
}
