import type {
  AdminListSmsLogsQuery,
  CheckSmsSettingsBody,
  SendTestSmsBody,
  UpdateSmsSettingsBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { SmsService } from './sms.service.ts';

export function createSmsController(service: SmsService) {
  const getSettings: RequestHandler = async (_req, res) => {
    res.json({ data: await service.getSettings() });
  };

  const updateSettings: RequestHandler = async (req, res) => {
    const data = await service.updateSettings(
      requireAuth(req).userId,
      req.body as UpdateSmsSettingsBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  const viewApiKey: RequestHandler = async (req, res) => {
    const data = await service.viewApiKey(requireAuth(req).userId, requestMeta(req));
    res.set('Cache-Control', 'no-store').json({ data });
  };

  const checkSettings: RequestHandler = async (req, res) => {
    const data = await service.checkSettings(req.body as CheckSmsSettingsBody);
    res.set('Cache-Control', 'no-store').json({ data });
  };

  const summary: RequestHandler = async (_req, res) => {
    res.json({ data: await service.summary() });
  };

  const listLogs: RequestHandler = async (req, res) => {
    res.json(await service.listLogs(req.query as unknown as AdminListSmsLogsQuery));
  };

  const sendTest: RequestHandler = async (req, res) => {
    const data = await service.sendTest(
      requireAuth(req).userId,
      (req.body as SendTestSmsBody).phone,
      requestMeta(req),
    );
    res.status(201).json({ data });
  };

  return {
    getSettings,
    updateSettings,
    viewApiKey,
    checkSettings,
    summary,
    listLogs,
    sendTest,
  };
}

export type SmsController = ReturnType<typeof createSmsController>;
