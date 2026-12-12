import {
  dataResponse,
  myWorkerProfileSchema,
  workerDashboardSchema,
  type Availability,
} from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

export const workerDashboardApi = {
  /** Counts and money for the dashboard. APPROVED workers only (403 WORKER_NOT_APPROVED). */
  get: async () =>
    (await apiRequest({ url: '/workers/me/dashboard' }, dataResponse(workerDashboardSchema))).data,
  setAvailability: async (availability: Availability) =>
    (
      await apiRequest(
        { url: '/workers/me/availability', method: 'PATCH', data: { availability } },
        dataResponse(myWorkerProfileSchema),
      )
    ).data,
};
