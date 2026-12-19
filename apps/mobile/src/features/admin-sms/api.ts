import {
  dataResponse,
  smsApiKeyResponseSchema,
  smsCheckResultSchema,
  smsLogSchema,
  smsSettingsSchema,
  smsSummarySchema,
  type UpdateSmsSettingsBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const SETTINGS_URL = '/admin/sms/settings';

export const adminSmsApi = {
  settings: async () =>
    (await apiRequest({ url: SETTINGS_URL }, dataResponse(smsSettingsSchema))).data,
  /** A left-out apiKey keeps the stored one. */
  updateSettings: async (body: UpdateSmsSettingsBody) =>
    (
      await apiRequest(
        { url: SETTINGS_URL, method: 'PUT', data: body },
        dataResponse(smsSettingsSchema),
      )
    ).data,
  /** The full stored key; the api audits each look. */
  apiKey: async () =>
    (await apiRequest({ url: `${SETTINGS_URL}/api-key` }, dataResponse(smsApiKeyResponseSchema)))
      .data.apiKey,
  /** Reads the balance with this key, or the stored one when left out. */
  check: async (apiKey: string | undefined) =>
    (
      await apiRequest(
        { url: `${SETTINGS_URL}/check`, method: 'POST', data: { apiKey } },
        dataResponse(smsCheckResultSchema),
      )
    ).data,
  /** The balance comes from BulkSMSBD on each call. */
  summary: async () =>
    (await apiRequest({ url: '/admin/sms/summary' }, dataResponse(smsSummarySchema))).data,
  sendTest: async (phone: string) =>
    (
      await apiRequest(
        { url: '/admin/sms/test', method: 'POST', data: { phone } },
        dataResponse(smsLogSchema.nullable()),
      )
    ).data,
};
