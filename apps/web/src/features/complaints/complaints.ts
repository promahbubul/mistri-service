import {
  createComplaintBodySchema,
  type Booking,
  type BookingSummary,
  type ComplaintStatus,
  type CreateComplaintBody,
  type Role,
} from '@mistri/shared';
import { z } from 'zod';

import { formatDate } from '@/lib/format';

/** What happens next, in words. A closed complaint shows the admin's decision instead. */
export const COMPLAINT_HINTS: Record<ComplaintStatus, string | null> = {
  OPEN: 'অভিযোগ পৌঁছেছে। অ্যাডমিন শিগগির দেখবেন।',
  IN_REVIEW: 'অ্যাডমিন দেখছেন। দরকার হলে আপনাকে ফোন করবেন।',
  RESOLVED: null,
  REJECTED: null,
};

/** An empty `bookingId` = a general complaint. */
export const complaintFormSchema = z.object({
  bookingId: z.string(),
  description: createComplaintBodySchema.shape.description,
});
export type ComplaintFormValues = z.infer<typeof complaintFormSchema>;

export const toComplaintBody = ({
  bookingId,
  description,
}: ComplaintFormValues): CreateComplaintBody => ({
  bookingId: bookingId || undefined,
  description,
});

/** "ইলেকট্রিশিয়ান · ১২ ডিসেম্বর ২০২৬ · B26-000123" */
export const bookingOption = (
  booking: Pick<BookingSummary, 'skill' | 'scheduledAt' | 'bookingNo'>,
) => [booking.skill.nameBn, formatDate(booking.scheduledAt), booking.bookingNo].join(' · ');

/**
 * Whether a booking's page offers "সমস্যা জানান". Not while the customer has "অভিযোগ করুন" among
 * the booking's own buttons (that one also stops the booking), nor when such a dispute is running.
 * A PENDING job is no longer the worker's.
 */
export const canReportProblem = (
  booking: Pick<Booking, 'status' | 'actions'>,
  role: Role | null,
): boolean => {
  if (role === 'CUSTOMER') {
    return booking.status !== 'DISPUTED' && !booking.actions.includes('DISPUTE');
  }
  return role === 'WORKER' && booking.status !== 'PENDING';
};
