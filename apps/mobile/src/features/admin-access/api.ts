import { accessSettingsSchema, dataResponse, type AccessSettings } from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const SETTINGS_URL = '/admin/settings/access';

export const adminAccessApi = {
  settings: async () =>
    (await apiRequest({ url: SETTINGS_URL }, dataResponse(accessSettingsSchema))).data,
  updateSettings: async (body: AccessSettings) =>
    (
      await apiRequest(
        { url: SETTINGS_URL, method: 'PUT', data: body },
        dataResponse(accessSettingsSchema),
      )
    ).data,
};
