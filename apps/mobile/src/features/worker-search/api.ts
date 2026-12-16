import {
  areaSchema,
  dataResponse,
  paginatedResponse,
  skillSchema,
  workerCardSchema,
  workerProfileSchema,
  workerReviewsResponseSchema,
  type SkillGroup,
  type WorkerSort,
} from '@/contracts';
import { z } from 'zod';

import { apiRequest } from '@/lib/api-client';

/** What the list screen can filter by (GET /workers). Price and rating filters are not in the API. */
export interface WorkerFilters {
  skill?: number;
  /** ENGINEER: every engineer, whatever the skill (decision 0008). */
  group?: SkillGroup;
  area?: number;
  onlineOnly?: boolean;
  sort: WorkerSort;
}

const PAGE_SIZE = 20;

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
    (await apiRequest({ url: `/workers/${id}` }, dataResponse(workerProfileSchema))).data,
  reviews: async (id: string, cursor: string | undefined) =>
    apiRequest(
      { url: `/workers/${id}/reviews`, params: { cursor, limit: 10 } },
      workerReviewsResponseSchema,
    ),
};
