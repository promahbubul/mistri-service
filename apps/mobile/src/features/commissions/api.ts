import {
  SETTLEMENT_MAX_COMMISSIONS,
  commissionsResponseSchema,
  dataResponse,
  paymentAccountsSchema,
  settlementSchema,
  type CommissionStatus,
  type CreateSettlementBody,
} from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

const PAGE_SIZE = 20;

export const commissionsApi = {
  /** The worker's own commissions; `meta` has the due totals whatever the filter. */
  list: async (status: CommissionStatus | undefined, cursor: string | undefined) =>
    apiRequest(
      { url: '/commissions', params: { status, cursor, limit: PAGE_SIZE } },
      commissionsResponseSchema,
    ),
  /** Every DUE commission at once (one settlement covers at most 100), for the pay screen. */
  due: async () =>
    apiRequest(
      { url: '/commissions', params: { status: 'DUE', limit: SETTLEMENT_MAX_COMMISSIONS } },
      commissionsResponseSchema,
    ),
  /** Where to send the money. A method missing here is not offered. */
  paymentAccounts: async () =>
    (await apiRequest({ url: '/payment-accounts' }, dataResponse(paymentAccountsSchema))).data,
  createSettlement: async (body: CreateSettlementBody) =>
    (
      await apiRequest(
        { url: '/commissions/settlements', method: 'POST', data: body },
        dataResponse(settlementSchema),
      )
    ).data,
};
