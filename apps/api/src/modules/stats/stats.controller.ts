import type { RequestHandler } from 'express';

import type { StatsService } from './stats.service.ts';

export function createStatsController(service: StatsService) {
  const get: RequestHandler = async (_req, res) => {
    res.json({ data: await service.get() });
  };
  return { get };
}

export type StatsController = ReturnType<typeof createStatsController>;
