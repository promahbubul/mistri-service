import type { ApiErrorCode, ErrorResponse } from '../contracts/index.ts';

export type ErrorDetails = NonNullable<ErrorResponse['error']['details']>;

/**
 * The only way to fail a request on purpose. The error handler turns it into
 * `{ error: { code, message, details? } }` with `status`. `message` is Bangla and shown to users.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: ErrorDetails | undefined;

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    details?: ErrorDetails,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
