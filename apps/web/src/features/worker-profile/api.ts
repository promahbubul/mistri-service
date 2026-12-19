import {
  dataResponse,
  myWorkerProfileSchema,
  portfolioItemSchema,
  type CreatePortfolioItemBody,
  type UpdateWorkerProfileBody,
} from '@/contracts';

import { apiClient, apiRequest } from '@/lib/api-client';

const portfolioUrl = (workerId: string | undefined) =>
  workerId ? `/admin/workers/${encodeURIComponent(workerId)}/portfolio` : '/workers/me/portfolio';

export const workerProfileApi = {
  /** Skills, areas, price and text. The NID can only change by applying again. */
  update: async (body: UpdateWorkerProfileBody) =>
    (
      await apiRequest(
        { url: '/workers/me', method: 'PATCH', data: body },
        dataResponse(myWorkerProfileSchema),
      )
    ).data,
  /** With `workerId` the staff change that worker's portfolio; else it is the worker's own. */
  addPortfolioItem: async (body: CreatePortfolioItemBody, workerId?: string) =>
    (
      await apiRequest(
        { url: portfolioUrl(workerId), method: 'POST', data: body },
        dataResponse(portfolioItemSchema),
      )
    ).data,
  deletePortfolioItem: async (id: string, workerId?: string) => {
    await apiClient.delete(`${portfolioUrl(workerId)}/${encodeURIComponent(id)}`);
  },
};
