import {
  sendTestSmsBodySchema,
  smsProviderSchema,
  updateSmsSettingsBodySchema,
  type SmsSettings,
} from '@/contracts';
import { z } from 'zod';

import { toAsciiDigits } from '@/lib/search';

/**
 * The gateway and its key; an empty key keeps the stored one. The cost per SMS and the low
 * balance mark are left out, so the api keeps what it has. The output is the api's body.
 */
export const smsSettingsFormSchema = z
  .object({
    provider: smsProviderSchema,
    senderId: z.string().trim(),
    apiKey: z.string().trim(),
  })
  .transform(({ senderId, apiKey, ...rest }): z.input<typeof updateSmsSettingsBodySchema> => ({
    ...rest,
    senderId: senderId || null,
    apiKey: apiKey || undefined,
  }))
  .pipe(updateSmsSettingsBodySchema);
export type SmsSettingsFormValues = z.input<typeof smsSettingsFormSchema>;

export const toSmsForm = (settings: SmsSettings): SmsSettingsFormValues => ({
  provider: settings.provider,
  senderId: settings.senderId ?? '',
  apiKey: '',
});

export const testSmsFormSchema = z.object({
  phone: z.string().transform(toAsciiDigits).pipe(sendTestSmsBodySchema.shape.phone),
});
export type TestSmsFormValues = z.input<typeof testSmsFormSchema>;
