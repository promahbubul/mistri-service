'use client';

import type { Booking, BookingActionBody, BookingScope } from '@/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { complaintQueryKeys } from '@/features/complaints/hooks';
import { workerDashboardQueryKey } from '@/features/worker-dashboard/hooks';

import { bookingsApi, type AnsweredAction } from './api';

export const bookingQueryKeys = {
  lists: ['bookings', 'list'] as const,
  list: (scope: BookingScope) => ['bookings', 'list', scope] as const,
  recent: ['bookings', 'list', 'recent'] as const,
  detail: (id: string) => ['bookings', 'detail', id] as const,
};

/** "চলমান" or "আগের"; "আরও দেখুন" loads the next page. */
export function useBookingList(scope: BookingScope) {
  return useInfiniteQuery({
    queryKey: bookingQueryKeys.list(scope),
    queryFn: ({ pageParam }) => bookingsApi.list(scope, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

/** The newest bookings, whatever their status: to say which one a complaint is about. */
export function useRecentBookings() {
  return useQuery({
    queryKey: bookingQueryKeys.recent,
    queryFn: async () => (await bookingsApi.list(undefined, undefined)).data,
  });
}

/** `enabled: false` waits, e.g. until a row menu opens. */
export function useBooking(id: string, enabled = true) {
  return useQuery({
    queryKey: bookingQueryKeys.detail(id),
    queryFn: () => bookingsApi.get(id),
    enabled,
  });
}

/** A booking moved on: the lists and the worker's counts are out of date. */
function useRefreshAround() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: bookingQueryKeys.lists });
    void queryClient.invalidateQueries({ queryKey: workerDashboardQueryKey });
    // A dispute is a complaint too.
    void queryClient.invalidateQueries({ queryKey: complaintQueryKeys.all });
  };
}

/** Show the booking as the api returned it. */
export function useBookingChanged() {
  const queryClient = useQueryClient();
  const refreshAround = useRefreshAround();
  return (booking: Booking) => {
    queryClient.setQueryData(bookingQueryKeys.detail(booking.id), booking);
    refreshAround();
  };
}

export function useCreateBooking() {
  const changed = useBookingChanged();
  return useMutation({ mutationFn: bookingsApi.create, onSuccess: changed });
}

export function useBookingAction<A extends AnsweredAction>(id: string, action: A) {
  const changed = useBookingChanged();
  return useMutation({
    mutationFn: (body: BookingActionBody<A>) => bookingsApi.act(id, action, body),
    onSuccess: changed,
  });
}

/** The worker turns a job down. The caller leaves the page: the booking is not theirs any more. */
export function useRejectBooking(id: string) {
  const queryClient = useQueryClient();
  const refreshAround = useRefreshAround();
  return useMutation({
    mutationFn: (body: BookingActionBody<'REJECT'>) => bookingsApi.reject(id, body),
    onSuccess: () => {
      // Only marked old: asking for it now would answer 404. It may be given to them again later.
      void queryClient.invalidateQueries({
        queryKey: bookingQueryKeys.detail(id),
        refetchType: 'none',
      });
      refreshAround();
    },
  });
}
