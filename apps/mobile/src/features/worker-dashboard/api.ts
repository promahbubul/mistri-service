import {
  dataResponse,
  myWorkerProfileSchema,
  workerDashboardSchema,
  type Availability,
} from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

export const workerApi = {
  /** The worker's own profile: photo, name, Mistri ID and approval status. */
  me: async () =>
    (await apiRequest({ url: '/workers/me' }, dataResponse(myWorkerProfileSchema))).data,
  /** Counts and money for the dashboard. APPROVED workers only (403 WORKER_NOT_APPROVED). */
  dashboard: async () =>
    (await apiRequest({ url: '/workers/me/dashboard' }, dataResponse(workerDashboardSchema))).data,
  setAvailability: async (availability: Availability) =>
    (
      await apiRequest(
        { url: '/workers/me/availability', method: 'PATCH', data: { availability } },
        dataResponse(myWorkerProfileSchema),
      )
    ).data,
};
