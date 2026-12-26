import type { PaymentAccounts, SettlementMethod } from '@/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { commissionsApi } from '@/features/commissions/api';
import { commissionQueryKeys } from '@/features/commissions/hooks';

import { adminSettingsApi } from './api';
import { withAccount } from './payment-accounts';

const queryKeys = {
  commission: ['admin', 'settings', 'commission'] as const,
  contact: ['admin', 'settings', 'contact'] as const,
  shop: ['shop', 'settings'] as const,
};

export function useCommissionSettings() {
  return useQuery({ queryKey: queryKeys.commission, queryFn: adminSettingsApi.commission });
}

export function useUpdateCommissionSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSettingsApi.updateCommission,
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKeys.commission, settings);
      // New limits change which workers are overdue.
      void queryClient.invalidateQueries({ queryKey: ['admin', 'commissions'] });
    },
  });
}

export function useContactSettings() {
  return useQuery({ queryKey: queryKeys.contact, queryFn: adminSettingsApi.contact });
}

export function useUpdateContactSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSettingsApi.updateContact,
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKeys.contact, settings);
      // The support buttons read GET /support-contact.
      void queryClient.invalidateQueries({ queryKey: ['support-contact'] });
    },
  });
}

export function useShopSettings() {
  return useQuery({ queryKey: queryKeys.shop, queryFn: adminSettingsApi.shop });
}

export function useUpdateShopSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSettingsApi.updateShop,
    onSuccess: (settings) => queryClient.setQueryData(queryKeys.shop, settings),
  });
}

/**
 * Saves one method (`change: undefined` turns it off). The api replaces all accounts at once, so
 * they are read again first: another admin's change to a different method must not be undone.
 */
export function useSavePaymentAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      method,
      change,
    }: {
      method: SettlementMethod;
      change: PaymentAccounts | undefined;
    }) => {
      const latest = await commissionsApi.paymentAccounts();
      return adminSettingsApi.replacePaymentAccounts(withAccount(latest, method, change));
    },
    onSuccess: (accounts) => {
      queryClient.setQueryData(commissionQueryKeys.paymentAccounts, accounts);
    },
  });
}
