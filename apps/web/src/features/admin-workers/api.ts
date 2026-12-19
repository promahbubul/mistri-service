import {
  adminCreateWorkerResponseSchema,
  adminWorkerSchema,
  dataResponse,
  paginatedResponse,
  workerCertificateResponseSchema,
  workerNidResponseSchema,
  type AdminCreateWorkerBody,
  type AdminUpdateWorkerBody,
  type SkillGroup,
  type WorkerStatus,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

import { ACTION_PATHS, type AdminWorkerAction } from './actions';

const PAGE_SIZE = 20;

export interface WorkerListFilter {
  status: WorkerStatus | undefined;
  /** MISTRI or ENGINEER workers only. */
  group?: SkillGroup | undefined;
  /** Name, phone or worker code, already through `searchText`. */
  q: string | undefined;
}

export const adminWorkersApi = {
  /** Newest applications first. */
  list: async (
    { status, group, q }: WorkerListFilter,
    cursor: string | undefined,
    limit = PAGE_SIZE,
  ) =>
    apiRequest(
      { url: '/admin/workers', params: { status, group, q, cursor, limit } },
      paginatedResponse(adminWorkerSchema),
    ),
  get: async (id: string) =>
    (await apiRequest({ url: `/admin/workers/${id}` }, dataResponse(adminWorkerSchema))).data,
  /** Every call is written to the audit log, so only call it when the admin asks to see the NID. */
  nid: async (id: string) =>
    (await apiRequest({ url: `/admin/workers/${id}/nid` }, dataResponse(workerNidResponseSchema)))
      .data,
  /** Audited like the NID: only when the admin asks to see the certificate. */
  certificate: async (id: string) =>
    (
      await apiRequest(
        { url: `/admin/workers/${id}/certificate` },
        dataResponse(workerCertificateResponseSchema),
      )
    ).data,
  /** The staff apply for someone; a new account's password is in the answer, once. */
  create: async (body: AdminCreateWorkerBody) =>
    (
      await apiRequest(
        { url: '/admin/workers', method: 'POST', data: body },
        dataResponse(adminCreateWorkerResponseSchema),
      )
    ).data,
  /** The staff edit the person and the profile; the api applies the worker's own rules. */
  update: async ({ id, body }: { id: string; body: AdminUpdateWorkerBody }) =>
    (
      await apiRequest(
        { url: `/admin/workers/${id}`, method: 'PATCH', data: body },
        dataResponse(adminWorkerSchema),
      )
    ).data,
  /** `reason` only for the actions that need one. */
  changeStatus: async ({
    id,
    action,
    reason,
  }: {
    id: string;
    action: AdminWorkerAction;
    reason?: string;
  }) =>
    (
      await apiRequest(
        {
          url: `/admin/workers/${id}/${ACTION_PATHS[action]}`,
          method: 'POST',
          data: reason === undefined ? undefined : { reason },
        },
        dataResponse(adminWorkerSchema),
      )
    ).data,
};
