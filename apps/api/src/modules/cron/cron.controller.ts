import { cronJobSchema } from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { AppError } from '../../shared/app-error.ts';

import type { CronService } from './cron.service.ts';

export function createCronController(service: CronService) {
  const run: RequestHandler = async (req, res) => {
    const job = cronJobSchema.safeParse(req.params.job);
    if (!job.success) throw new AppError(404, 'NOT_FOUND', 'এই ঠিকানায় কিছু পাওয়া যায়নি');
    const result = await service.run(job.data);
    req.log.info({ cron: result }, 'Cron job finished');
    res.json({ data: result });
  };
  return { run };
}

export type CronController = ReturnType<typeof createCronController>;
