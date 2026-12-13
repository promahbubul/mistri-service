import { adminStatsSchema, dataResponse } from '@/contracts';

import { apiRequest } from '@/lib/api-client';

export const adminDashboardApi = {
  get: async () => (await apiRequest({ url: '/admin/stats' }, dataResponse(adminStatsSchema))).data,
};
