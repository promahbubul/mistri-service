import type {
  CreateAreaBody,
  CreateSkillBody,
  UpdateAreaBody,
  UpdateSkillBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { CatalogService } from './catalog.service.ts';

/** Skills and areas change rarely: let apps and proxies reuse the public lists for a while. */
const PUBLIC_CACHE = 'public, max-age=300';

/** validate() has already replaced req.params with { id: number }. */
function idParam(params: unknown): number {
  return (params as { id: number }).id;
}

export function createCatalogController(service: CatalogService) {
  const listSkills: RequestHandler = async (_req, res) => {
    const data = await service.listSkills();
    res.setHeader('Cache-Control', PUBLIC_CACHE);
    res.json({ data });
  };

  const listAreas: RequestHandler = async (_req, res) => {
    const data = await service.listAreas();
    res.setHeader('Cache-Control', PUBLIC_CACHE);
    res.json({ data });
  };

  const adminListSkills: RequestHandler = async (_req, res) => {
    res.json({ data: await service.adminListSkills() });
  };

  const adminListAreas: RequestHandler = async (_req, res) => {
    res.json({ data: await service.adminListAreas() });
  };

  const createSkill: RequestHandler = async (req, res) => {
    const data = await service.createSkill(
      requireAuth(req).userId,
      req.body as CreateSkillBody,
      requestMeta(req),
    );
    res.status(201).json({ data });
  };

  const updateSkill: RequestHandler = async (req, res) => {
    const data = await service.updateSkill(
      requireAuth(req).userId,
      idParam(req.params),
      req.body as UpdateSkillBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  const deleteSkill: RequestHandler = async (req, res) => {
    await service.deleteSkill(requireAuth(req).userId, idParam(req.params), requestMeta(req));
    res.status(204).end();
  };

  const deleteArea: RequestHandler = async (req, res) => {
    await service.deleteArea(requireAuth(req).userId, idParam(req.params), requestMeta(req));
    res.status(204).end();
  };

  const createArea: RequestHandler = async (req, res) => {
    const data = await service.createArea(
      requireAuth(req).userId,
      req.body as CreateAreaBody,
      requestMeta(req),
    );
    res.status(201).json({ data });
  };

  const updateArea: RequestHandler = async (req, res) => {
    const data = await service.updateArea(
      requireAuth(req).userId,
      idParam(req.params),
      req.body as UpdateAreaBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  return {
    listSkills,
    listAreas,
    adminListSkills,
    adminListAreas,
    createSkill,
    updateSkill,
    deleteSkill,
    deleteArea,
    createArea,
    updateArea,
  };
}

export type CatalogController = ReturnType<typeof createCatalogController>;
