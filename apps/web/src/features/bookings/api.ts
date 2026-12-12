import {
  bookingActionPath,
  bookingSchema,
  bookingSummarySchema,
  dataResponse,
  paginatedResponse,
  type BookingAction,
  type BookingActionBody,
  type BookingScope,
  type CreateBookingBody,
} from '@mistri/shared';

import { apiClient, apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

/** After REJECT the booking is no longer the worker's, so the api sends nothing back (204). */
export type AnsweredAction = Exclude<BookingAction, 'REJECT'>;

export const bookingsApi = {
  create: async (body: CreateBookingBody) =>
    (
      await apiRequest(
        { url: '/bookings', method: 'POST', data: body },
        dataResponse(bookingSchema),
      )
    ).data,
  /** The caller's own bookings (customer) or jobs (worker); the api decides by role. */
  list: async (scope: BookingScope | undefined, cursor: string | undefined) =>
    apiRequest(
      { url: '/bookings', params: { scope, cursor, limit: PAGE_SIZE } },
      paginatedResponse(bookingSummarySchema),
    ),
  get: async (id: string) =>
    (await apiRequest({ url: `/bookings/${encodeURIComponent(id)}` }, dataResponse(bookingSchema)))
      .data,
  /** Any action but REJECT; answers with the booking as it is now. */
  act: async <A extends AnsweredAction>(id: string, action: A, body: BookingActionBody<A>) =>
    (
      await apiRequest(
        { url: bookingActionPath(action, encodeURIComponent(id)), method: 'POST', data: body },
        dataResponse(bookingSchema),
      )
    ).data,
  reject: async (id: string, body: BookingActionBody<'REJECT'>): Promise<void> => {
    await apiClient.post(bookingActionPath('REJECT', encodeURIComponent(id)), body);
  },
};
