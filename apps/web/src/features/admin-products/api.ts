import {
  adminProductSchema,
  dataResponse,
  paginatedResponse,
  type CreateProductBody,
  type UpdateProductBody,
} from '@/contracts';

import { apiClient, apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

/** undefined = no filter. */
export interface AdminProductFilter {
  q: string | undefined;
  skill: number | undefined;
  isActive: boolean | undefined;
  inStock: boolean | undefined;
  storeId: number | undefined;
}

/** There is no GET for one product, so the list is where products are read and changed. */
export const adminProductsApi = {
  /** In the order of the shop, switched-off products included. */
  list: (filter: AdminProductFilter, cursor: string | undefined, limit = PAGE_SIZE) =>
    apiRequest(
      { url: '/admin/products', params: { ...filter, cursor, limit } },
      paginatedResponse(adminProductSchema),
    ),
  create: async (body: CreateProductBody) =>
    (
      await apiRequest(
        { url: '/admin/products', method: 'POST', data: body },
        dataResponse(adminProductSchema),
      )
    ).data,
  update: async ({ id, body }: { id: string; body: UpdateProductBody }) =>
    (
      await apiRequest(
        { url: `/admin/products/${id}`, method: 'PATCH', data: body },
        dataResponse(adminProductSchema),
      )
    ).data,
  /** Only a product nobody has ordered; 409 otherwise. */
  remove: (id: string) => apiClient.delete(`/admin/products/${id}`),
};
