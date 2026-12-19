import { bdPhoneSchema, formatPhoneLocal, toBanglaDigits, type AccessSettings } from '@/contracts';
import { z } from 'zod';

import { toAsciiDigits } from '@/lib/search';

/** A whole number within the api's limits, with the message in Bangla. */
const count = (min: number, max: number) => {
  const message = `${toBanglaDigits(min)} থেকে ${toBanglaDigits(max)}-এর মধ্যে দিন`;
  return z
    .string()
    .transform(toAsciiDigits)
    .pipe(z.string().regex(/^\d{1,4}$/, 'সংখ্যায় লিখুন'))
    .transform(Number)
    .pipe(z.number().min(min, message).max(max, message));
};

/** Typed text (Bangla digits too); an empty support number means none is shown. */
export const accessSettingsFormSchema = z.object({
  supportPhone: z
    .string()
    .transform(toAsciiDigits)
    .pipe(z.union([z.literal('').transform(() => null), bdPhoneSchema])),
  maxAccountsPerDevice: count(1, 20),
  maxOtpPerDevicePerDay: count(1, 100),
  maxOtpPerIpPerDay: count(1, 1000),
});
export type AccessSettingsFormValues = z.input<typeof accessSettingsFormSchema>;

export const toAccessForm = (settings: AccessSettings): AccessSettingsFormValues => ({
  supportPhone: settings.supportPhone ? formatPhoneLocal(settings.supportPhone) : '',
  maxAccountsPerDevice: String(settings.maxAccountsPerDevice),
  maxOtpPerDevicePerDay: String(settings.maxOtpPerDevicePerDay),
  maxOtpPerIpPerDay: String(settings.maxOtpPerIpPerDay),
});
