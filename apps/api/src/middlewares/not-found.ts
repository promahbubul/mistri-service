import type { RequestHandler } from 'express';

import { AppError } from '../shared/app-error.ts';

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'এই ঠিকানায় কিছু পাওয়া যায়নি'));
};
