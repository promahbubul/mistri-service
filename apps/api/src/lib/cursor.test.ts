import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { AppError } from '../shared/app-error.ts';

import { decodeCursor, encodeCursor, paginate } from './cursor.ts';

const schema = z.object({ v: z.number(), id: z.string() });

describe('cursor', () => {
  it('round-trips a value and returns undefined without a cursor', () => {
    const cursor = encodeCursor({ v: 3, id: 'a' });
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(cursor, schema)).toEqual({ v: 3, id: 'a' });
    expect(decodeCursor(undefined, schema)).toBeUndefined();
  });

  it('answers 400 at query.cursor for garbage and for the wrong shape', () => {
    for (const bad of ['%%%', encodeCursor('x'), encodeCursor({ v: 'x', id: 'a' })]) {
      try {
        decodeCursor(bad, schema);
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).details?.[0]?.path).toBe('query.cursor');
      }
    }
  });

  it('cuts the extra row and builds the next cursor from the last kept row', () => {
    const rows = [1, 2, 3].map((v) => ({ v, id: String(v) }));
    const more = paginate(rows, 2, ({ v, id }) => ({ v, id }));
    expect(more.items).toHaveLength(2);
    expect(decodeCursor(more.nextCursor ?? undefined, schema)).toEqual({ v: 2, id: '2' });
    expect(paginate(rows, 3, (row) => row).nextCursor).toBeNull();
  });
});
