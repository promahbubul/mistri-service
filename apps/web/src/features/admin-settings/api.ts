import {
  commissionSettingsSchema,
  dataResponse,
  paymentAccountsSchema,
  type PaymentAccounts,
  type UpdateCommissionSettingsBody,
} from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

const URL = '/admin/settings/commission';

export const adminSettingsApi = {
  commission: async () =>
    (await apiRequest({ url: URL }, dataResponse(commissionSettingsSchema))).data,
  /** Writes only the sent fields. Commissions that already exist keep their rate. */
  updateCommission: async (body: UpdateCommissionSettingsBody) =>
    (
      await apiRequest(
        { url: URL, method: 'PATCH', data: body },
        dataResponse(commissionSettingsSchema),
      )
    ).data,
  /** Replaces every account: a method left out is turned off. Reading them is commissionsApi's. */
  replacePaymentAccounts: async (accounts: PaymentAccounts) =>
    (
      await apiRequest(
        { url: '/admin/settings/payment-accounts', method: 'PUT', data: accounts },
        dataResponse(paymentAccountsSchema),
      )
    ).data,
};
