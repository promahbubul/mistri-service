import {
  sendTestSmsBodySchema,
  smsProviderSchema,
  updateSmsSettingsBodySchema,
  type SmsSettings,
  type UpdateSmsSettingsBody,
} from '@/contracts';
import { z } from 'zod';

import { hundredths, typed, UP_TO_2_DECIMALS } from '@/features/admin-settings/schemas';

const taka = (example: string) =>
  typed(UP_TO_2_DECIMALS, `টাকার পরিমাণ সংখ্যায় লিখুন, যেমন ${example}`).transform(hundredths);

/** The form types taka; an empty key keeps the stored one. The output is the api's body. */
export const smsSettingsFormSchema = z
  .object({
    provider: smsProviderSchema,
    senderId: z.string().trim(),
    apiKey: z.string().trim(),
    costPerSms: taka('০.৩৫'),
    lowBalance: taka('৫০'),
  })
  .transform(({ senderId, apiKey, ...rest }): z.input<typeof updateSmsSettingsBodySchema> => ({
    ...rest,
    senderId: senderId || null,
    apiKey: apiKey || undefined,
  }))
  .pipe(updateSmsSettingsBodySchema);
export type SmsSettingsFormValues = z.input<typeof smsSettingsFormSchema>;
export type SmsSettingsFormOutput = UpdateSmsSettingsBody;

export const toSmsForm = (settings: SmsSettings): SmsSettingsFormValues => ({
  provider: settings.provider,
  senderId: settings.senderId ?? '',
  apiKey: '',
  costPerSms: String(settings.costPerSms / 100),
  lowBalance: String(settings.lowBalance / 100),
});

export const testSmsFormSchema = sendTestSmsBodySchema;
export type TestSmsFormValues = z.input<typeof testSmsFormSchema>;
