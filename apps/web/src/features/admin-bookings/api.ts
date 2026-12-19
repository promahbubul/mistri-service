import {
  assignCandidateSchema,
  bookingSchema,
  bookingSummarySchema,
  dataResponse,
  onBehalfActionPath,
  paginatedResponse,
  type AdminCreateBookingBody,
  type AdminUpdateBookingBody,
  type BookingStatus,
  type OnBehalfAction,
} from '@/contracts';
import { z } from 'zod';

import { apiRequest } from '@/lib/api-client';

import { dayRange } from './actions';

const PAGE_SIZE = 20;

export interface AdminBookingFilter {
  status: BookingStatus | undefined;
  /** The day of the job in Dhaka, "2026-12-12"; empty for any day. */
  day: string;
  /** Booking number or customer phone, already through `searchText`. */
  q: string | undefined;
  /** One person's bookings, for their own page. */
  customerId?: string;
  workerId?: string;
}

/** One booking and its actions go through `bookingsApi`: the api decides by role. */
export const adminBookingsApi = {
  /** Newest first. */
  list: async (
    { status, day, q, customerId, workerId }: AdminBookingFilter,
    cursor: string | undefined,
    limit = PAGE_SIZE,
  ) =>
    apiRequest(
      {
        url: '/admin/bookings',
        params: { status, q, customerId, workerId, ...dayRange(day), cursor, limit },
      },
      paginatedResponse(bookingSummarySchema),
    ),
  /** A booking taken by phone, for a customer who has an account. */
  create: async (body: AdminCreateBookingBody) =>
    (
      await apiRequest(
        { url: '/admin/bookings', method: 'POST', data: body },
        dataResponse(bookingSchema),
      )
    ).data,
  /** Corrects the place, the work, the time or the bill; audited by the api. */
  update: async (id: string, body: AdminUpdateBookingBody) =>
    (
      await apiRequest(
        { url: `/admin/bookings/${encodeURIComponent(id)}`, method: 'PATCH', data: body },
        dataResponse(bookingSchema),
      )
    ).data,
  /** The worker's own step, taken for them after a phone call. */
  actForWorker: async (id: string, action: OnBehalfAction, body: object) =>
    (
      await apiRequest(
        { url: onBehalfActionPath(action, encodeURIComponent(id)), method: 'POST', data: body },
        dataResponse(bookingSchema),
      )
    ).data,
  /** Approved workers with the skill, best choice first; the one the customer asked for leads. */
  candidates: async (bookingId: string, includeOtherAreas: boolean) =>
    (
      await apiRequest(
        {
          url: `/admin/bookings/${encodeURIComponent(bookingId)}/candidates`,
          params: { includeOtherAreas },
        },
        dataResponse(z.array(assignCandidateSchema)),
      )
    ).data,
};
