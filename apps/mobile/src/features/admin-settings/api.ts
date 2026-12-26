import {
  commissionSettingsSchema,
  contactSettingsSchema,
  dataResponse,
  paymentAccountsSchema,
  shopSettingsSchema,
  type ContactSettings,
  type PaymentAccounts,
  type UpdateCommissionSettingsBody,
  type UpdateShopSettingsBody,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

const URL = '/admin/settings/commission';

const CONTACT_URL = '/admin/settings/contact';

export const adminSettingsApi = {
  contact: async () =>
    (await apiRequest({ url: CONTACT_URL }, dataResponse(contactSettingsSchema))).data,
  /** Replaces every contact detail; null hides that line. */
  updateContact: async (body: ContactSettings) =>
    (
      await apiRequest(
        { url: CONTACT_URL, method: 'PUT', data: body },
        dataResponse(contactSettingsSchema),
      )
    ).data,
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
  /** The public read: what every buyer is charged. */
  shop: async () =>
    (await apiRequest({ url: '/shop/settings' }, dataResponse(shopSettingsSchema))).data,
  /** Orders that already exist keep their delivery charge. */
  updateShop: async (body: UpdateShopSettingsBody) =>
    (
      await apiRequest(
        { url: '/admin/shop/settings', method: 'PATCH', data: body },
        dataResponse(shopSettingsSchema),
      )
    ).data,
};
