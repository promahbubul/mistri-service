import {
  adminAreaSchema,
  adminSkillSchema,
  dataResponse,
  type CreateAreaBody,
  type CreateSkillBody,
  type UpdateAreaBody,
  type UpdateSkillBody,
} from '@mistri/shared';
import { z } from 'zod';

import { apiRequest } from '@/lib/api-client';

const skill = dataResponse(adminSkillSchema);
const area = dataResponse(adminAreaSchema);

/** Nothing here can be deleted, only switched off: old bookings and workers point at it. */
export const adminCatalogApi = {
  /** In display order, switched-off ones included. */
  skills: async () =>
    (await apiRequest({ url: '/admin/skills' }, dataResponse(z.array(adminSkillSchema)))).data,
  createSkill: async (data: CreateSkillBody) =>
    (await apiRequest({ url: '/admin/skills', method: 'POST', data }, skill)).data,
  updateSkill: async ({ id, body }: { id: number; body: UpdateSkillBody }) =>
    (await apiRequest({ url: `/admin/skills/${id}`, method: 'PATCH', data: body }, skill)).data,

  areas: async () =>
    (await apiRequest({ url: '/admin/areas' }, dataResponse(z.array(adminAreaSchema)))).data,
  createArea: async (data: CreateAreaBody) =>
    (await apiRequest({ url: '/admin/areas', method: 'POST', data }, area)).data,
  updateArea: async ({ id, body }: { id: number; body: UpdateAreaBody }) =>
    (await apiRequest({ url: `/admin/areas/${id}`, method: 'PATCH', data: body }, area)).data,
};
