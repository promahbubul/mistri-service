import { dataResponse, myWorkerProfileSchema, type ApplyWorkerBody } from '@mistri/shared';

import { apiRequest } from '@/lib/api-client';

export const workerApplyApi = {
  /** Creates the worker (PENDING_VERIFICATION) and makes the user a WORKER. */
  apply: async (body: ApplyWorkerBody) =>
    (
      await apiRequest(
        { url: '/workers/apply', method: 'POST', data: body },
        dataResponse(myWorkerProfileSchema),
      )
    ).data,
};
