import type { RequestHandler } from 'express';
import type { z } from 'zod';

import { AppError, type ErrorDetails } from '../shared/app-error.ts';

export interface RequestSchemas {
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
}

const PARTS = ['params', 'query', 'body'] as const;

/**
 * Validate `req.params`, `req.query` and `req.body` with zod (schemas from @mistri/shared).
 * On success the parsed values (defaults applied, phones normalised…) replace the raw ones.
 * On failure: 400 VALIDATION_ERROR with one detail per problem, path prefixed by the part.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const details: ErrorDetails = [];
    for (const part of PARTS) {
      const schema = schemas[part];
      if (!schema) continue;
      // Express 5 leaves req.body undefined when nothing was sent (e.g. POST /auth/logout from web).
      const input: unknown = part === 'body' ? (req.body ?? {}) : req[part];
      const result = schema.safeParse(input);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            path: [part, ...issue.path.map(String)].join('.'),
            message: issue.message,
          });
        }
        continue;
      }
      // Express 5 exposes req.query as a getter, so redefine instead of assigning.
      Object.defineProperty(req, part, {
        value: result.data,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
    if (details.length > 0) {
      next(new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', details));
      return;
    }
    next();
  };
}
