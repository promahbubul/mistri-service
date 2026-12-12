import { errorResponseSchema, type ApiErrorCode } from '@mistri/shared';
import { isAxiosError } from 'axios';

/** Codes the client adds on top of the API's own (it never sends these). */
export type ClientErrorCode = 'NETWORK_ERROR' | 'INVALID_RESPONSE';

export interface ApiErrorDetail {
  path: string;
  message: string;
}

/**
 * Every failed API call ends up as this, so screens handle one shape:
 * `code` to branch on, `message` (Bangla) to show, `details` for form fields.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | ClientErrorCode | (string & {});
  readonly details: ApiErrorDetail[];

  constructor(options: {
    status: number;
    code: ApiError['code'];
    message: string;
    details?: ApiErrorDetail[];
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.details = options.details ?? [];
  }

  /**
   * Field errors keyed by path, ready for react-hook-form's setError. The api names the part of the
   * request first ("body.trxId"); forms only know the field ("trxId").
   */
  fieldErrors(): Record<string, string> {
    return Object.fromEntries(
      this.details.map((d) => [d.path.replace(/^(body|query|params)\./, ''), d.message]),
    );
  }
}

export const NETWORK_ERROR_MESSAGE = 'সার্ভারে পৌঁছানো যাচ্ছে না। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।';
export const UNKNOWN_ERROR_MESSAGE = 'কিছু একটা সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।';

/** Turn anything thrown by axios (or our own code) into an ApiError. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (isAxiosError(error)) {
    if (!error.response) {
      return new ApiError({ status: 0, code: 'NETWORK_ERROR', message: NETWORK_ERROR_MESSAGE });
    }
    const parsed = errorResponseSchema.safeParse(error.response.data);
    if (parsed.success) {
      return new ApiError({ status: error.response.status, ...parsed.data.error });
    }
    return new ApiError({
      status: error.response.status,
      code: 'INTERNAL_ERROR',
      message: UNKNOWN_ERROR_MESSAGE,
    });
  }

  return new ApiError({ status: 0, code: 'INTERNAL_ERROR', message: UNKNOWN_ERROR_MESSAGE });
}
