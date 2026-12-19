import type {
  AdminListReviewsQuery,
  AdminUpdateReviewBody,
  CreateReviewData,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { ReviewsService } from './reviews.service.ts';

export function createReviewsController(service: ReviewsService) {
  const create: RequestHandler = async (req, res) => {
    const data = await service.create(
      requireAuth(req),
      String(req.params.id),
      req.body as CreateReviewData,
      requestMeta(req),
    );
    res.status(201).json({ data });
  };

  const adminList: RequestHandler = async (req, res) => {
    res.json(await service.adminList(req.query as unknown as AdminListReviewsQuery));
  };

  const setHidden: RequestHandler = async (req, res) => {
    const data = await service.setHidden(
      requireAuth(req).userId,
      String(req.params.id),
      (req.body as AdminUpdateReviewBody).hidden,
      requestMeta(req),
    );
    res.json({ data });
  };

  return { create, adminList, setHidden };
}

export type ReviewsController = ReturnType<typeof createReviewsController>;
