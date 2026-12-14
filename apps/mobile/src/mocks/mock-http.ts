/**
 * Small helpers shared by the fake API files (mock-*.ts).
 * Every answer is parsed with the src/contracts schema first, so it cannot drift from the contract.
 */
import {
  errorResponseSchema,
  type ApiErrorCode,
  type AuthUser,
  type MyWorkerProfile,
} from '@/contracts';
import { z } from 'zod';

export interface MockResult {
  status: number;
  body?: unknown;
}

/** A fake user; `worker` is there once they applied. */
export interface MockPerson {
  user: AuthUser;
  worker?: MyWorkerProfile;
}

export const ok = <S extends z.ZodType>(schema: S, body: z.input<S>, status = 200): MockResult => ({
  status,
  body: schema.parse(body),
});

export const fail = (status: number, code: ApiErrorCode, message: string): MockResult =>
  ok(errorResponseSchema, { error: { code, message } }, status);

export function validationError(issues: z.core.$ZodIssue[]): MockResult {
  return ok(
    errorResponseSchema,
    {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'তথ্যে ভুল আছে',
        details: issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    },
    400,
  );
}

/** A field error for one upload key that does not belong to the caller. */
export const badUploadKey = (field: (string | number)[], key: string): MockResult =>
  validationError([{ code: 'custom', path: field, message: 'সঠিক ফাইল নয়', input: key }]);

/** Offset-based cursors are enough for fake data; the real api's cursor is opaque too. */
export function page<T>(items: readonly T[], query: { cursor?: string; limit: number }) {
  const start = query.cursor ? Number(query.cursor) : 0;
  const slice = items.slice(start, start + query.limit);
  const next = start + query.limit < items.length ? String(start + query.limit) : null;
  return { data: slice, meta: { nextCursor: next } };
}

/** Random UUID v4 (Hermes has no crypto.randomUUID). Fake data only, so Math.random is fine. */
export function fakeUuid(): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16));
  hex[12] = '4';
  hex[16] = '89ab'[Math.floor(Math.random() * 4)] ?? '8';
  return `${hex.slice(0, 8).join('')}-${hex.slice(8, 12).join('')}-${hex.slice(12, 16).join('')}-${hex.slice(16, 20).join('')}-${hex.slice(20).join('')}`;
}

/** Upload key → the local file it came from, so fake items show the real picture. */
const uploads = new Map<string, string>();

/** lib/upload calls this instead of sending the file to Cloudinary while mocking. */
export function rememberMockUpload(key: string, uri: string): void {
  uploads.set(key, uri);
}

/** Where a fake upload can be seen: the local file, or a made-up Cloudinary link. */
export function mockUploadUrl(key: string): string {
  return uploads.get(key) ?? `https://res.cloudinary.com/mock/${key}`;
}
