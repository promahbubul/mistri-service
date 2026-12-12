'use client';

import { useQuery } from '@tanstack/react-query';

import { earningsApi } from './api';
import { periodQuery, type EarningsPeriod } from './ranges';

export const earningsQueryKeys = {
  all: ['earnings'] as const,
  report: (period: EarningsPeriod) => ['earnings', period] as const,
};

export function useEarnings(period: EarningsPeriod) {
  return useQuery({
    queryKey: earningsQueryKeys.report(period),
    queryFn: () => earningsApi.report(periodQuery(period, new Date())),
  });
}
