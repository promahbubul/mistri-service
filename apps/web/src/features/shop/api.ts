import {
  dataResponse,
  orderSchema,
  paginatedResponse,
  productSchema,
  shopSettingsSchema,
  type CreateOrderBody,
} from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

import type { ProductFilters } from './filters';

const PAGE_SIZE = 12;

export const shopApi = {
  /** Products on sale, in the order the admin chose. */
  products: (filters: ProductFilters, cursor: string | undefined, limit = PAGE_SIZE) =>
    apiRequest(
      {
        url: '/products',
        params: {
          skill: filters.skill,
          q: filters.q,
          inStock: filters.inStockOnly ? 'true' : undefined,
          cursor,
          limit,
        },
      },
      paginatedResponse(productSchema),
    ),
  product: async (id: string) =>
    (await apiRequest({ url: `/products/${encodeURIComponent(id)}` }, dataResponse(productSchema)))
      .data,
  /** The one home delivery fee. */
  settings: async () =>
    (await apiRequest({ url: '/shop/settings' }, dataResponse(shopSettingsSchema))).data,
  createOrder: async (body: CreateOrderBody) =>
    (await apiRequest({ url: '/orders', method: 'POST', data: body }, dataResponse(orderSchema)))
      .data,
};
