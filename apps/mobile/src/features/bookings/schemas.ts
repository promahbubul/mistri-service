import {
  BOOKING_MAX_PHOTOS,
  SCHEDULE_PROBLEM_MESSAGES,
  createBookingBodySchema,
  scheduleProblem,
  toBanglaDigits,
  type CreateBookingBody,
} from '@mistri/shared';
import type { Control } from 'react-hook-form';
import { z } from 'zod';

import { dhakaToUtc } from './schedule';

const photoSchema = z.object({ key: z.string(), uri: z.string() });
export type FormPhoto = z.infer<typeof photoSchema>;

const picked = (message: string) =>
  z
    .number()
    .nullable()
    .refine((id) => id !== null, message);

/** Why the chosen day and time cannot be booked now, or null. */
function scheduleIssue(value: { day: string; time: string }) {
  return scheduleProblem(dhakaToUtc(value.day, value.time), new Date());
}

/**
 * The booking form. Day and time are picked separately (Asia/Dhaka) and become `scheduledAt`
 * in `toCreateBody`; the text rules are the api's own (createBookingBodySchema).
 */
export const bookingFormSchema = z
  .object({
    skillId: picked('কী কাজ করাতে চান, বাছুন'),
    areaId: picked('এলাকা বাছুন'),
    address: createBookingBodySchema.shape.address,
    description: createBookingBodySchema.shape.description,
    day: z.string().min(1, 'কোন দিন আসবেন, বাছুন'),
    time: z.string().min(1, 'কয়টায় আসবেন, বাছুন'),
    photos: z
      .array(photoSchema)
      .max(BOOKING_MAX_PHOTOS, `সর্বোচ্চ ${toBanglaDigits(BOOKING_MAX_PHOTOS)}টা ছবি দেওয়া যাবে`),
    requestedWorkerId: z.string().nullable(),
  })
  .refine((value) => scheduleIssue(value) === null, {
    path: ['time'],
    // Checked even while other fields still have problems, so the time message shows at once.
    when: ({ value }) => {
      const v = value as { day?: unknown; time?: unknown };
      return (
        typeof v.day === 'string' && v.day !== '' && typeof v.time === 'string' && v.time !== ''
      );
    },
    error: (issue) =>
      SCHEDULE_PROBLEM_MESSAGES[
        scheduleIssue(issue.input as { day: string; time: string }) ?? 'INVALID'
      ],
  });

export type BookingFormValues = z.input<typeof bookingFormSchema>;
export type BookingFormData = z.output<typeof bookingFormSchema>;
export type BookingField = keyof BookingFormValues;
export type BookingControl = Control<BookingFormValues, unknown, BookingFormData>;

export function emptyBookingForm(initial: {
  skillId?: number;
  areaId?: number;
  requestedWorkerId?: string;
}): BookingFormValues {
  return {
    skillId: initial.skillId ?? null,
    areaId: initial.areaId ?? null,
    address: '',
    description: '',
    day: '',
    time: '',
    photos: [],
    requestedWorkerId: initial.requestedWorkerId ?? null,
  };
}

export function toCreateBody(data: BookingFormData): CreateBookingBody {
  return {
    skillId: data.skillId ?? 0,
    areaId: data.areaId ?? 0,
    address: data.address,
    description: data.description,
    scheduledAt: dhakaToUtc(data.day, data.time),
    mediaKeys: data.photos.map((photo) => photo.key),
    requestedWorkerId: data.requestedWorkerId ?? undefined,
  };
}

/** Where an api field error belongs on the form ("mediaKeys.2" → the photos). */
export function formFieldOf(apiPath: string): BookingField | null {
  const top = apiPath.split('.')[0];
  switch (top) {
    case 'skillId':
    case 'areaId':
    case 'address':
    case 'description':
      return top;
    case 'scheduledAt':
      return 'time';
    case 'mediaKeys':
      return 'photos';
    default:
      return null;
  }
}
