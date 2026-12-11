import {
  dataResponse,
  myWorkerProfileSchema,
  portfolioItemSchema,
  type CreatePortfolioItemBody,
  type UpdateWorkerProfileBody,
} from '@mistri/shared';

import { apiClient, apiRequest } from '@/lib/api-client';

export const workerProfileApi = {
  /** Skills, areas, price and text. The NID can only change by applying again. */
  update: async (body: UpdateWorkerProfileBody) =>
    (
      await apiRequest(
        { url: '/workers/me', method: 'PATCH', data: body },
        dataResponse(myWorkerProfileSchema),
      )
    ).data,
  addPortfolioItem: async (body: CreatePortfolioItemBody) =>
    (
      await apiRequest(
        { url: '/workers/me/portfolio', method: 'POST', data: body },
        dataResponse(portfolioItemSchema),
      )
    ).data,
  deletePortfolioItem: async (id: string) => {
    await apiClient.delete(`/workers/me/portfolio/${encodeURIComponent(id)}`);
  },
};
