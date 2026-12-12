import {
  REPORT_CONTENT_TYPES,
  reportFileName,
  type ReportQuery,
  type ReportType,
} from '@mistri/shared';
import type { AxiosInstance } from 'axios';

import { apiClient } from '@/lib/api-client';
import { ApiError, UNKNOWN_ERROR_MESSAGE } from '@/lib/api-error';

/** The api reads up to 10,000 rows and builds the file before it is all sent. */
const DOWNLOAD_TIMEOUT_MS = 60_000;

export interface ReportRequest {
  type: ReportType;
  query: ReportQuery;
}

/** A refusal comes as JSON although a file was asked for; read it so its message can be shown. */
function readRefusal(data: ArrayBuffer, _headers: unknown, status?: number): unknown {
  if (status === undefined || status < 400) return data;
  try {
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    return null;
  }
}

/** The finished file and the name to save it under (the BFF does not pass the api's on). */
export async function downloadReport(
  { type, query }: ReportRequest,
  client: AxiosInstance = apiClient,
): Promise<{ file: Blob; fileName: string }> {
  const contentType = REPORT_CONTENT_TYPES[query.format];
  const response = await client.get<ArrayBuffer>(`/admin/reports/${type}`, {
    params: query,
    responseType: 'arraybuffer',
    timeout: DOWNLOAD_TIMEOUT_MS,
    headers: { Accept: `${contentType}, application/json` },
    transformResponse: readRefusal,
  });
  // Anything else saved as .xlsx would be a file that Excel cannot open.
  if (!String(response.headers['content-type']).startsWith(contentType)) {
    throw new ApiError({
      status: response.status,
      code: 'INVALID_RESPONSE',
      message: UNKNOWN_ERROR_MESSAGE,
    });
  }
  return {
    file: new Blob([response.data], { type: contentType }),
    fileName: reportFileName(type, query.from, query.to, query.format),
  };
}
