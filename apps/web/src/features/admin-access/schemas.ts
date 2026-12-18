import {
  bdPhoneSchema,
  toBanglaDigits,
  createAccessBlockBodySchema,
  type AccessBlockEffect,
  type AccessBlockKind,
  type AccessSettings,
} from '@/contracts';
import { z } from 'zod';

import { toAsciiDigits } from '@/features/commissions/schemas';

/** A whole number within the api's limits, with the message in Bangla. */
const count = (min: number, max: number) =>
  z
    .string()
    .transform((value) => toAsciiDigits(value).trim())
    .pipe(z.string().regex(/^\d{1,4}$/, 'সংখ্যায় লিখুন'))
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, `${toBanglaDigits(min)} থেকে ${toBanglaDigits(max)}-এর মধ্যে দিন`)
        .max(max, `${toBanglaDigits(min)} থেকে ${toBanglaDigits(max)}-এর মধ্যে দিন`),
    );

/** Typed text (Bangla digits too); an empty support number means none is shown. */
export const accessSettingsFormSchema = z.object({
  supportPhone: z
    .string()
    .transform((value) => toAsciiDigits(value).trim())
    .pipe(z.union([z.literal('').transform(() => null), bdPhoneSchema])),
  maxAccountsPerDevice: count(1, 20),
  maxOtpPerDevicePerDay: count(1, 100),
  maxOtpPerIpPerDay: count(1, 1000),
}) satisfies z.ZodType<AccessSettings, AccessSettingsFormInput>;
export type AccessSettingsFormValues = z.input<typeof accessSettingsFormSchema>;
type AccessSettingsFormInput = Record<keyof AccessSettings, string>;

export const toAccessForm = (settings: AccessSettings): AccessSettingsFormValues => ({
  supportPhone: settings.supportPhone ? `0${settings.supportPhone.slice(4)}` : '',
  maxAccountsPerDevice: String(settings.maxAccountsPerDevice),
  maxOtpPerDevicePerDay: String(settings.maxOtpPerDevicePerDay),
  maxOtpPerIpPerDay: String(settings.maxOtpPerIpPerDay),
});

/** "How long": hours, or until removed. */
export const BLOCK_DURATIONS = [
  { value: '24', label: '২৪ ঘণ্টা' },
  { value: '168', label: '৭ দিন' },
  { value: '720', label: '৩০ দিন' },
  { value: '', label: 'তুলে না দেওয়া পর্যন্ত' },
] as const;

export interface BlockFormValues {
  kind: AccessBlockKind;
  value: string;
  effect: AccessBlockEffect;
  hours: string;
  note: string;
}

/** The form's text to the api body; the value is checked by kind (phone, device id or IP). */
export const blockFormSchema = z
  .object({
    kind: z.enum(['PHONE', 'DEVICE', 'IP']),
    value: z.string().trim().min(1, 'এই ঘরটা খালি রাখা যাবে না'),
    effect: z.enum(['BLOCK', 'ALLOW']),
    hours: z.string(),
    note: z.string().trim().max(200, '২০০ অক্ষরের বেশি নয়'),
  })
  .transform(
    ({ kind, value, effect, hours, note }) =>
      // Checked by kind in the pipe below.
      ({
        kind,
        value: kind === 'PHONE' ? toAsciiDigits(value) : value,
        effect,
        hours: hours ? Number(hours) : null,
        note: note || null,
      }) as z.input<typeof createAccessBlockBodySchema>,
  )
  .pipe(createAccessBlockBodySchema);
