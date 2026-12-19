/**
 * The staff's booking form: a booking taken by phone, or the correction of one. The values are
 * what the fields hold (Dhaka day and time, taka as typed); the api's own rules check them.
 */
import {
  adminCreateBookingBodySchema,
  editableBookingFields,
  staffScheduleProblem,
  type AdminCreateBookingBody,
  type AdminUpdateBookingBody,
  type Booking,
} from '@/contracts';

import { dhakaDayTime, dhakaToUtc } from '@/features/bookings/schedule';
import { completeFormSchema } from '@/features/bookings/schemas';

export interface BookingDraft {
  skillId: string;
  areaId: string;
  address: string;
  description: string;
  day: string;
  time: string;
  /** Taka, only while the bill can change. */
  amount: string;
}
export type BookingDraftErrors = Partial<Record<keyof BookingDraft, string>>;
type Checked<Body> = { body: Body } | { errors: BookingDraftErrors };

export const emptyBookingDraft: BookingDraft = {
  skillId: '',
  areaId: '',
  address: '',
  description: '',
  day: '',
  time: '',
  amount: '',
};

export function draftOfBooking(booking: Booking): BookingDraft {
  return {
    skillId: String(booking.skill.id),
    areaId: String(booking.area.id),
    address: booking.address,
    description: booking.description,
    ...dhakaDayTime(booking.scheduledAt),
    amount: booking.finalAmount === null ? '' : String(booking.finalAmount / 100),
  };
}

const { address: addressSchema, description: descriptionSchema } =
  adminCreateBookingBodySchema.shape;

function textErrors(draft: BookingDraft): BookingDraftErrors {
  return {
    areaId: draft.areaId ? undefined : 'এলাকা বাছুন',
    address: addressSchema.safeParse(draft.address).error?.issues[0]?.message,
    description: descriptionSchema.safeParse(draft.description).error?.issues[0]?.message,
  };
}

function timeErrors(draft: BookingDraft, now: Date): BookingDraftErrors {
  if (!draft.day) return { day: 'কোন দিন, বাছুন' };
  if (!draft.time) return { time: 'কয়টায়, বাছুন' };
  return { time: staffScheduleProblem(dhakaToUtc(draft.day, draft.time), now) ?? undefined };
}

const hasErrors = (errors: BookingDraftErrors) => Object.values(errors).some(Boolean);

export function toAdminCreateBody(
  draft: BookingDraft,
  customerId: string,
  now: Date,
): Checked<AdminCreateBookingBody> {
  const errors = {
    skillId: draft.skillId ? undefined : 'কী কাজ, বাছুন',
    ...textErrors(draft),
    ...timeErrors(draft, now),
  };
  if (hasErrors(errors)) return { errors };
  return {
    body: {
      customerId,
      skillId: Number(draft.skillId),
      areaId: Number(draft.areaId),
      address: draft.address.trim(),
      description: draft.description.trim(),
      scheduledAt: dhakaToUtc(draft.day, draft.time),
    },
  };
}

/** Only what was changed; an empty body means nothing was. */
export function toAdminUpdateBody(
  draft: BookingDraft,
  booking: Booking,
  now: Date,
): Checked<AdminUpdateBookingBody> {
  const may = editableBookingFields(booking.status);
  const old = draftOfBooking(booking);
  const moved = may.scheduledAt && (draft.day !== old.day || draft.time !== old.time);
  const amount =
    may.finalAmount && draft.amount !== old.amount
      ? completeFormSchema.shape.amount.safeParse(draft.amount)
      : null;
  const errors = {
    ...textErrors(draft),
    ...(moved ? timeErrors(draft, now) : {}),
    ...(amount ? { amount: amount.error?.issues[0]?.message } : {}),
  };
  if (hasErrors(errors)) return { errors };
  const address = draft.address.trim();
  const description = draft.description.trim();
  return {
    body: {
      ...(draft.areaId !== old.areaId ? { areaId: Number(draft.areaId) } : {}),
      ...(address !== old.address ? { address } : {}),
      ...(description !== old.description ? { description } : {}),
      ...(moved ? { scheduledAt: dhakaToUtc(draft.day, draft.time) } : {}),
      ...(amount?.success ? { finalAmount: amount.data } : {}),
    },
  };
}

/** Where an api field error belongs on the form. */
export function draftFieldOf(apiPath: string): keyof BookingDraft | null {
  const top = apiPath.split('.')[0] ?? '';
  if (top === 'scheduledAt') return 'time';
  if (top === 'finalAmount') return 'amount';
  return top === 'skillId' || top === 'areaId' || top === 'address' || top === 'description'
    ? top
    : null;
}
