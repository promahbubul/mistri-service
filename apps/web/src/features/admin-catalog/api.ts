import {
  adminAreaSchema,
  adminSkillSchema,
  dataResponse,
  type CreateAreaBody,
  type CreateSkillBody,
  type UpdateAreaBody,
  type UpdateSkillBody,
} from '@/contracts';
import { z } from 'zod';

import { apiClient, apiRequest } from '@/lib/api-client';

const skill = dataResponse(adminSkillSchema);
const area = dataResponse(adminAreaSchema);

/** One that was used can only be switched off: old bookings and workers point at it (409). */
export const adminCatalogApi = {
  /** In display order, switched-off ones included. */
  skills: async () =>
    (await apiRequest({ url: '/admin/skills' }, dataResponse(z.array(adminSkillSchema)))).data,
  createSkill: async (data: CreateSkillBody) =>
    (await apiRequest({ url: '/admin/skills', method: 'POST', data }, skill)).data,
  updateSkill: async ({ id, body }: { id: number; body: UpdateSkillBody }) =>
    (await apiRequest({ url: `/admin/skills/${id}`, method: 'PATCH', data: body }, skill)).data,
  deleteSkill: (id: number) => apiClient.delete(`/admin/skills/${id}`),

  areas: async () =>
    (await apiRequest({ url: '/admin/areas' }, dataResponse(z.array(adminAreaSchema)))).data,
  createArea: async (data: CreateAreaBody) =>
    (await apiRequest({ url: '/admin/areas', method: 'POST', data }, area)).data,
  updateArea: async ({ id, body }: { id: number; body: UpdateAreaBody }) =>
    (await apiRequest({ url: `/admin/areas/${id}`, method: 'PATCH', data: body }, area)).data,
  deleteArea: (id: number) => apiClient.delete(`/admin/areas/${id}`),
};
