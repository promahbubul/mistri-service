import {
  areaSchema,
  dataResponse,
  paginatedResponse,
  skillSchema,
  workerCardSchema,
  workerProfileSchema,
  workerReviewsResponseSchema,
} from '@/contracts';
import { z } from 'zod';

import { apiRequest } from '@/lib/api-client';

import type { WorkerFilters } from './filters';

const PAGE_SIZE = 12;

export const catalogApi = {
  /** GET /skills and GET /areas answer `{ data: [...] }` (whole lists, they are small). */
  skills: async () =>
    (await apiRequest({ url: '/skills' }, dataResponse(z.array(skillSchema)))).data,
  areas: async () => (await apiRequest({ url: '/areas' }, dataResponse(z.array(areaSchema)))).data,
};

export const workersApi = {
  list: async (filters: WorkerFilters, cursor: string | undefined, limit = PAGE_SIZE) =>
    apiRequest(
      {
        url: '/workers',
        params: {
          skill: filters.skill,
          group: filters.group,
          area: filters.area,
          online: filters.onlineOnly ? 'true' : undefined,
          sort: filters.sort,
          cursor,
          limit,
        },
      },
      paginatedResponse(workerCardSchema),
    ),
  get: async (id: string) =>
    (
      await apiRequest(
        { url: `/workers/${encodeURIComponent(id)}` },
        dataResponse(workerProfileSchema),
      )
    ).data,
  reviews: async (id: string, cursor: string | undefined) =>
    apiRequest(
      { url: `/workers/${encodeURIComponent(id)}/reviews`, params: { cursor, limit: 10 } },
      workerReviewsResponseSchema,
    ),
};
