import {
  adminWorkerSchema,
  dataResponse,
  paginatedResponse,
  workerCertificateResponseSchema,
  workerNidResponseSchema,
  type AdminUpdateWorkerBody,
  type WorkerStatus,
} from '@/contracts';

import { apiRequest } from '@/lib/api-client';

import { ACTION_PATHS, type AdminWorkerAction } from './actions';

const PAGE_SIZE = 20;

export interface WorkerListFilter {
  status: WorkerStatus | undefined;
  /** Name, phone or worker code, already through `searchText`. */
  q: string | undefined;
}

export const adminWorkersApi = {
  /** Newest applications first. */
  list: async ({ status, q }: WorkerListFilter, cursor: string | undefined) =>
    apiRequest(
      { url: '/admin/workers', params: { status, q, cursor, limit: PAGE_SIZE } },
      paginatedResponse(adminWorkerSchema),
    ),
  get: async (id: string) =>
    (
      await apiRequest(
        { url: `/admin/workers/${encodeURIComponent(id)}` },
        dataResponse(adminWorkerSchema),
      )
    ).data,
  /** Every call is written to the audit log, so only call it when the admin asks to see the NID. */
  nid: async (id: string) =>
    (
      await apiRequest(
        { url: `/admin/workers/${encodeURIComponent(id)}/nid` },
        dataResponse(workerNidResponseSchema),
      )
    ).data,
  /** Audited like the NID: only when the admin asks to see the certificate. */
  certificate: async (id: string) =>
    (
      await apiRequest(
        { url: `/admin/workers/${encodeURIComponent(id)}/certificate` },
        dataResponse(workerCertificateResponseSchema),
      )
    ).data,
  /** The staff edit the person and the profile; the api applies the worker's own rules. */
  update: async ({ id, body }: { id: string; body: AdminUpdateWorkerBody }) =>
    (
      await apiRequest(
        { url: `/admin/workers/${encodeURIComponent(id)}`, method: 'PATCH', data: body },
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
          url: `/admin/workers/${encodeURIComponent(id)}/${ACTION_PATHS[action]}`,
          method: 'POST',
          data: reason === undefined ? undefined : { reason },
        },
        dataResponse(adminWorkerSchema),
      )
    ).data,
};
