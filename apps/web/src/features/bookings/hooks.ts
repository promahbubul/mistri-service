'use client';

import type { Booking, BookingAction, BookingActionBody, BookingScope } from '@mistri/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { bookingsApi } from './api';

export const bookingQueryKeys = {
  lists: ['bookings', 'list'] as const,
  list: (scope: BookingScope) => ['bookings', 'list', scope] as const,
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

export function useBooking(id: string) {
  return useQuery({ queryKey: bookingQueryKeys.detail(id), queryFn: () => bookingsApi.get(id) });
}

/** Show the booking as the api returned it; the lists are out of date now. */
function useBookingChanged() {
  const queryClient = useQueryClient();
  return (booking: Booking) => {
    queryClient.setQueryData(bookingQueryKeys.detail(booking.id), booking);
    void queryClient.invalidateQueries({ queryKey: bookingQueryKeys.lists });
  };
}

export function useCreateBooking() {
  const changed = useBookingChanged();
  return useMutation({ mutationFn: bookingsApi.create, onSuccess: changed });
}

export function useBookingAction<A extends BookingAction>(id: string, action: A) {
  const changed = useBookingChanged();
  return useMutation({
    mutationFn: (body: BookingActionBody<A>) => bookingsApi.act(id, action, body),
    onSuccess: changed,
  });
}
