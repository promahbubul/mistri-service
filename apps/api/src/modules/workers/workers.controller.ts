import type {
  ApplyWorkerData,
  CreatePortfolioItemData,
  EarningsQuery,
  ListWorkerReviewsQuery,
  ListWorkersQuery,
  UpdateAvailabilityBody,
  UpdateWorkerProfileData,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { WorkerDashboardService } from './worker-dashboard.service.ts';
import type { WorkerSearchService } from './worker-search.service.ts';
import type { WorkersService } from './workers.service.ts';

export function createWorkersController(
  service: WorkersService,
  search: WorkerSearchService,
  dashboard: WorkerDashboardService,
) {
  /** 201 for a new application, 200 when a REJECTED worker re-applies. */
  const apply: RequestHandler = async (req, res) => {
    const { created, profile } = await service.apply(
      requireAuth(req),
      req.body as ApplyWorkerData,
      requestMeta(req),
    );
    res.status(created ? 201 : 200).json({ data: profile });
  };

  const getMe: RequestHandler = async (req, res) => {
    res.json({ data: await service.getMe(requireAuth(req).userId) });
  };

  const updateMe: RequestHandler = async (req, res) => {
    const data = await service.updateMe(
      requireAuth(req).userId,
      req.body as UpdateWorkerProfileData,
    );
    res.json({ data });
  };

  const setAvailability: RequestHandler = async (req, res) => {
    const { availability } = req.body as UpdateAvailabilityBody;
    res.json({ data: await service.setAvailability(requireAuth(req).userId, availability) });
  };

  const addPortfolioItem: RequestHandler = async (req, res) => {
    const data = await service.addPortfolioItem(
      requireAuth(req).userId,
      req.body as CreatePortfolioItemData,
    );
    res.status(201).json({ data });
  };

  const deletePortfolioItem: RequestHandler = async (req, res) => {
    await service.deletePortfolioItem(requireAuth(req).userId, String(req.params.id));
    res.status(204).end();
  };

  const list: RequestHandler = async (req, res) => {
    const { items, nextCursor } = await search.search(req.query as unknown as ListWorkersQuery);
    res.json({ data: items, meta: { nextCursor } });
  };

  const getProfile: RequestHandler = async (req, res) => {
    res.json({ data: await search.getProfile(String(req.params.id)) });
  };

  const listReviews: RequestHandler = async (req, res) => {
    res.json(
      await search.listReviews(
        String(req.params.id),
        req.query as unknown as ListWorkerReviewsQuery,
      ),
    );
  };

  const getDashboard: RequestHandler = async (req, res) => {
    res.json({ data: await dashboard.dashboard(requireAuth(req).userId) });
  };

  const getEarnings: RequestHandler = async (req, res) => {
    const data = await dashboard.earnings(
      requireAuth(req).userId,
      req.query as unknown as EarningsQuery,
    );
    res.json({ data });
  };

  return {
    apply,
    getMe,
    updateMe,
    setAvailability,
    addPortfolioItem,
    deletePortfolioItem,
    list,
    getProfile,
    listReviews,
    getDashboard,
    getEarnings,
  };
}

export type WorkersController = ReturnType<typeof createWorkersController>;
