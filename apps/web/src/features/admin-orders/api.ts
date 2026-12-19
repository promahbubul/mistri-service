import {
  adminOrderDetailSchema,
  adminOrderSchema,
  dataResponse,
  ORDER_ACTION_ROUTES,
  paginatedResponse,
  type AdminUpdateOrderBody,
  type DeliveryMethod,
  type OrderStatus,
  type PaymentStatus,
  type ReviewOrderPaymentBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

import type { OrderActionRequest } from './actions';

const PAGE_SIZE = 20;
const orderUrl = (id: string) => `/admin/orders/${encodeURIComponent(id)}`;

/** undefined = no filter. */
export interface AdminOrderFilter {
  status: OrderStatus | undefined;
  paymentStatus: PaymentStatus | undefined;
  deliveryMethod: DeliveryMethod | undefined;
  /** A whole order number or the start of a TrxID, already through `searchText`. */
  q: string | undefined;
  /** One customer's orders, for their own page. */
  buyerId?: string;
}

export const adminOrdersApi = {
  /** Everyone's shop orders, newest first. */
  list: (filter: AdminOrderFilter, cursor: string | undefined, limit = PAGE_SIZE) =>
    apiRequest(
      { url: '/admin/orders', params: { ...filter, cursor, limit } },
      paginatedResponse(adminOrderSchema),
    ),
  get: async (id: string) =>
    (await apiRequest({ url: orderUrl(id) }, dataResponse(adminOrderDetailSchema))).data,
  /** Corrects the phone, place, note or quantities; audited by the api. */
  update: async (id: string, body: AdminUpdateOrderBody) =>
    (
      await apiRequest(
        { url: orderUrl(id), method: 'PATCH', data: body },
        dataResponse(adminOrderDetailSchema),
      )
    ).data,
  act: async (id: string, { action, body }: OrderActionRequest) =>
    (
      await apiRequest(
        { url: `${orderUrl(id)}/${ORDER_ACTION_ROUTES[action]}`, method: 'POST', data: body },
        dataResponse(adminOrderDetailSchema),
      )
    ).data,
  reviewPayment: async (id: string, body: ReviewOrderPaymentBody) =>
    (
      await apiRequest(
        { url: `${orderUrl(id)}/payment`, method: 'POST', data: body },
        dataResponse(adminOrderDetailSchema),
      )
    ).data,
};
