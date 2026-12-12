import { adminStatsSchema, dataResponse } from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

export const adminDashboardApi = {
  get: async () => (await apiRequest({ url: '/admin/stats' }, dataResponse(adminStatsSchema))).data,
};
