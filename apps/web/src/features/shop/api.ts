import {
  dataResponse,
  orderDetailSchema,
  orderSchema,
  paginatedResponse,
  productSchema,
  shopSettingsSchema,
  type CancelOrderBody,
  type CreateOrderBody,
  type OrderStatus,
  type ResubmitOrderPaymentBody,
} from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

import type { ProductFilters } from './filters';

const PAGE_SIZE = 12;
const ORDER_PAGE_SIZE = 10;
const orderUrl = (id: string) => `/orders/${encodeURIComponent(id)}`;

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
  /** The caller's own orders, newest first. */
  orders: (status: OrderStatus | undefined, cursor: string | undefined, limit = ORDER_PAGE_SIZE) =>
    apiRequest(
      { url: '/orders', params: { status, cursor, limit } },
      paginatedResponse(orderSchema),
    ),
  order: async (id: string) =>
    (await apiRequest({ url: orderUrl(id) }, dataResponse(orderDetailSchema))).data,
  cancelOrder: async (id: string, body: CancelOrderBody) =>
    (
      await apiRequest(
        { url: `${orderUrl(id)}/cancel`, method: 'POST', data: body },
        dataResponse(orderDetailSchema),
      )
    ).data,
  /** A new TrxID after the admin could not match the first one. */
  resubmitPayment: async (id: string, body: ResubmitOrderPaymentBody) =>
    (
      await apiRequest(
        { url: `${orderUrl(id)}/payment`, method: 'POST', data: body },
        dataResponse(orderDetailSchema),
      )
    ).data,
};
