import type { AssignCandidatesQuery, BookingActionData } from '@mistri/shared';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { BookingActionsService } from './booking-actions.service.ts';

export function createBookingActionsController(service: BookingActionsService) {
  const cancel: RequestHandler = async (req, res) => {
    const { reason } = req.body as BookingActionData<'CANCEL'>;
    const data = await service.cancel(
      requireAuth(req),
      String(req.params.id),
      reason,
      requestMeta(req),
    );
    res.json({ data });
  };

  const assign: RequestHandler = async (req, res) => {
    const { workerId, note } = req.body as BookingActionData<'ASSIGN'>;
    const data = await service.assign(
      requireAuth(req),
      String(req.params.id),
      workerId,
      note,
      requestMeta(req),
    );
    res.json({ data });
  };

  const unassign: RequestHandler = async (req, res) => {
    const { reason } = req.body as BookingActionData<'UNASSIGN'>;
    const data = await service.unassign(
      requireAuth(req),
      String(req.params.id),
      reason,
      requestMeta(req),
    );
    res.json({ data });
  };

  const candidates: RequestHandler = async (req, res) => {
    const data = await service.candidates(
      String(req.params.id),
      req.query as unknown as AssignCandidatesQuery,
    );
    res.json({ data });
  };

  return { cancel, assign, unassign, candidates };
}

export type BookingActionsController = ReturnType<typeof createBookingActionsController>;
