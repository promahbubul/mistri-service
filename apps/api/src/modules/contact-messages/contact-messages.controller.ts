import type {
  AdminListContactMessagesQuery,
  CreateContactMessageData,
  UpdateContactMessageBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { ContactMessagesService } from './contact-messages.service.ts';

export function createContactMessagesController(service: ContactMessagesService) {
  const create: RequestHandler = async (req, res) => {
    res.status(201).json({ data: await service.create(req.body as CreateContactMessageData) });
  };

  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.query as unknown as AdminListContactMessagesQuery));
  };

  const update: RequestHandler = async (req, res) => {
    const data = await service.updateStatus(
      requireAuth(req).userId,
      String(req.params.id),
      (req.body as UpdateContactMessageBody).status,
      requestMeta(req),
    );
    res.json({ data });
  };

  return { create, list, update };
}

export type ContactMessagesController = ReturnType<typeof createContactMessagesController>;
