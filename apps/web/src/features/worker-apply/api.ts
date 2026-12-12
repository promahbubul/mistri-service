import { dataResponse, myWorkerProfileSchema, type ApplyWorkerBody } from '@mistri/shared';

import { webSessionResponseSchema } from '@/features/auth/schemas';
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
  me: async () =>
    (await apiRequest({ url: '/workers/me' }, dataResponse(myWorkerProfileSchema))).data,
  /** New session for the new role: the BFF rewrites the role cookie that proxy.ts reads. */
  refreshSession: async () =>
    (await apiRequest({ url: '/auth/refresh', method: 'POST', data: {} }, webSessionResponseSchema))
      .data,
};
