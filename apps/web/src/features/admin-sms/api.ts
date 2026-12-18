import {
  dataResponse,
  paginatedResponse,
  smsCheckResultSchema,
  smsApiKeyResponseSchema,
  smsLogSchema,
  smsSettingsSchema,
  smsSummarySchema,
  type SmsPurpose,
  type SmsStatus,
  type UpdateSmsSettingsBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

export interface SmsLogFilter {
  status?: SmsStatus;
  purpose?: SmsPurpose;
  /** A full number; the api keeps the whole number, the list shows it masked. */
  phone?: string;
}

export const adminSmsApi = {
  settings: async () =>
    (await apiRequest({ url: '/admin/sms/settings' }, dataResponse(smsSettingsSchema))).data,
  /** A left-out apiKey keeps the stored one. */
  updateSettings: async (body: UpdateSmsSettingsBody) =>
    (
      await apiRequest(
        { url: '/admin/sms/settings', method: 'PUT', data: body },
        dataResponse(smsSettingsSchema),
      )
    ).data,
  /** The full stored key; the api audits each look. */
  apiKey: async () =>
    (
      await apiRequest(
        { url: '/admin/sms/settings/api-key' },
        dataResponse(smsApiKeyResponseSchema),
      )
    ).data.apiKey,
  /** Reads the balance with this key, or the stored one when left out. */
  check: async (apiKey: string | undefined) =>
    (
      await apiRequest(
        { url: '/admin/sms/settings/check', method: 'POST', data: { apiKey } },
        dataResponse(smsCheckResultSchema),
      )
    ).data,
  /** The balance comes from BulkSMSBD on each call. */
  summary: async () =>
    (await apiRequest({ url: '/admin/sms/summary' }, dataResponse(smsSummarySchema))).data,
  logs: (filter: SmsLogFilter, cursor: string | undefined, limit: number) =>
    apiRequest(
      { url: '/admin/sms/logs', params: { ...filter, cursor, limit } },
      paginatedResponse(smsLogSchema),
    ),
  sendTest: async (phone: string) =>
    (
      await apiRequest(
        { url: '/admin/sms/test', method: 'POST', data: { phone } },
        dataResponse(smsLogSchema.nullable()),
      )
    ).data,
};
