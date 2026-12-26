'use client';

import type { PaymentAccounts, SettlementMethod } from '@/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminCommissionQueryKeys } from '@/features/admin-commissions/hooks';
import { commissionsApi } from '@/features/commissions/api';
import { commissionQueryKeys } from '@/features/commissions/hooks';
import { shopQueryKeys } from '@/features/shop/hooks';

import { adminSettingsApi } from './api';
import { withAccount } from './payment-accounts';

const commissionSettingsQueryKey = ['admin', 'settings', 'commission'] as const;

export function useCommissionSettings() {
  return useQuery({
    queryKey: commissionSettingsQueryKey,
    queryFn: adminSettingsApi.commission,
  });
}

export function useUpdateCommissionSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSettingsApi.updateCommission,
    onSuccess: (settings) => {
      queryClient.setQueryData(commissionSettingsQueryKey, settings);
      // New limits change which workers are overdue.
      void queryClient.invalidateQueries({ queryKey: adminCommissionQueryKeys.all });
    },
  });
}

const contactSettingsQueryKey = ['admin', 'settings', 'contact'] as const;

export function useContactSettings() {
  return useQuery({ queryKey: contactSettingsQueryKey, queryFn: adminSettingsApi.contact });
}

export function useUpdateContactSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSettingsApi.updateContact,
    onSuccess: (settings) => {
      queryClient.setQueryData(contactSettingsQueryKey, settings);
      // The contact page, footer and support buttons read GET /support-contact.
      void queryClient.invalidateQueries({ queryKey: ['support-contact'] });
    },
  });
}

export function useUpdateShopSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminSettingsApi.updateShop,
    onSuccess: (settings) => queryClient.setQueryData(shopQueryKeys.settings, settings),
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
