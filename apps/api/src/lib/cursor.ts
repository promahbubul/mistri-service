import type { z } from 'zod';

import { AppError } from '../shared/app-error.ts';

/**
 * Opaque keyset cursors for `?cursor=&limit=` lists: base64url JSON of the last row's sort keys.
 * Clients pass `meta.nextCursor` back unchanged; anything else is 400 at `query.cursor`.
 */
export function encodeCursor(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

const invalidCursor = () =>
  new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
    { path: 'query.cursor', message: 'তালিকার পরের পাতা পাওয়া যায়নি, আবার শুরু থেকে দেখুন' },
  ]);

/** undefined without a cursor (first page). */
export function decodeCursor<T>(cursor: string | undefined, schema: z.ZodType<T>): T | undefined {
  if (cursor === undefined) return undefined;
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw invalidCursor();
  }
  const result = schema.safeParse(json);
  if (!result.success) throw invalidCursor();
  return result.data;
}

/**
 * Rows were fetched with `take: limit + 1`: cut the extra row and build the next cursor from the
 * last row kept, or null on the last page.
 */
export function paginate<Row>(
  rows: Row[],
  limit: number,
  cursorOf: (row: Row) => unknown,
): { items: Row[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: rows.length > limit && last !== undefined ? encodeCursor(cursorOf(last)) : null,
  };
}
