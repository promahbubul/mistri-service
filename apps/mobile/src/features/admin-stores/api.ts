import {
  dataResponse,
  storeSalesSchema,
  storeSchema,
  type CreateStoreBody,
  type StoreSalesQuery,
  type UpdateStoreBody,
} from '@/contracts';
import { z } from 'zod';

import { apiClient, apiRequest } from '@/lib/api-client';

/** Few stores: the whole list comes at once, ours first. */
export const adminStoresApi = {
  list: async (isActive?: boolean) =>
    (
      await apiRequest(
        { url: '/admin/stores', params: { isActive } },
        dataResponse(z.array(storeSchema)),
      )
    ).data,
  create: async (body: CreateStoreBody) =>
    (
      await apiRequest(
        { url: '/admin/stores', method: 'POST', data: body },
        dataResponse(storeSchema),
      )
    ).data,
  update: async ({ id, body }: { id: number; body: UpdateStoreBody }) =>
    (
      await apiRequest(
        { url: `/admin/stores/${id}`, method: 'PATCH', data: body },
        dataResponse(storeSchema),
      )
    ).data,
  /** Only a store with no products or orders; 409 otherwise. */
  remove: (id: number) => apiClient.delete(`/admin/stores/${id}`),
  /** Sales and profit of delivered orders (admin only). */
  sales: async (query: StoreSalesQuery) =>
    (
      await apiRequest(
        { url: '/admin/stores/sales', params: query },
        dataResponse(storeSalesSchema),
      )
    ).data,
};
