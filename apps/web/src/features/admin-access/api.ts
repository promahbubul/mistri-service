import {
  accessBlockSchema,
  accessSettingsSchema,
  dataResponse,
  paginatedResponse,
  type AccessBlockEffect,
  type AccessBlockKind,
  type AccessSettings,
  type CreateAccessBlockBody,
} from '@/contracts';

import { apiClient, apiRequest } from '@/lib/api-client';

export interface AccessBlockFilter {
  kind?: AccessBlockKind;
  effect?: AccessBlockEffect;
}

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
  blocks: async (filter: AccessBlockFilter, cursor: string | undefined, limit: number) =>
    apiRequest(
      { url: '/admin/access-blocks', params: { ...filter, cursor, limit } },
      paginatedResponse(accessBlockSchema),
    ),
  /** The same kind and value again replaces the old row. */
  createBlock: async (body: CreateAccessBlockBody) =>
    (
      await apiRequest(
        { url: '/admin/access-blocks', method: 'POST', data: body },
        dataResponse(accessBlockSchema),
      )
    ).data,
  removeBlock: async (id: string) => {
    await apiClient.delete(`/admin/access-blocks/${encodeURIComponent(id)}`);
  },
};
