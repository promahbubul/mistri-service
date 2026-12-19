import type {
  AdminCompleteBookingData,
  AdminUpdateBookingData,
  AssignCandidatesQuery,
  BookingActionData,
} from '../../contracts/index.ts';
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

  const accept: RequestHandler = async (req, res) => {
    const data = await service.accept(requireAuth(req), String(req.params.id), requestMeta(req));
    res.json({ data });
  };

  /** 204: after rejecting, the worker no longer sees the booking. */
  const reject: RequestHandler = async (req, res) => {
    const { reason } = req.body as BookingActionData<'REJECT'>;
    await service.reject(requireAuth(req), String(req.params.id), reason, requestMeta(req));
    res.status(204).end();
  };

  const start: RequestHandler = async (req, res) => {
    const { mediaKeys } = req.body as BookingActionData<'START'>;
    const data = await service.start(
      requireAuth(req),
      String(req.params.id),
      mediaKeys,
      requestMeta(req),
    );
    res.json({ data });
  };

  const complete: RequestHandler = async (req, res) => {
    const data = await service.complete(
      requireAuth(req),
      String(req.params.id),
      req.body as BookingActionData<'COMPLETE'>,
      requestMeta(req),
    );
    res.json({ data });
  };

  /** Start and complete by the admin: no photos. */
  const startFor: RequestHandler = async (req, res) => {
    const data = await service.start(requireAuth(req), String(req.params.id), [], requestMeta(req));
    res.json({ data });
  };

  const completeFor: RequestHandler = async (req, res) => {
    const data = await service.complete(
      requireAuth(req),
      String(req.params.id),
      { ...(req.body as AdminCompleteBookingData), mediaKeys: [] },
      requestMeta(req),
    );
    res.json({ data });
  };

  const update: RequestHandler = async (req, res) => {
    const data = await service.update(
      requireAuth(req),
      String(req.params.id),
      req.body as AdminUpdateBookingData,
      requestMeta(req),
    );
    res.json({ data });
  };

  const confirm: RequestHandler = async (req, res) => {
    const { paymentMethod } = req.body as BookingActionData<'CONFIRM'>;
    const data = await service.confirm(
      requireAuth(req),
      String(req.params.id),
      paymentMethod,
      requestMeta(req),
    );
    res.json({ data });
  };

  const dispute: RequestHandler = async (req, res) => {
    const { reason } = req.body as BookingActionData<'DISPUTE'>;
    const data = await service.dispute(
      requireAuth(req),
      String(req.params.id),
      reason,
      requestMeta(req),
    );
    res.json({ data });
  };

  const resolve: RequestHandler = async (req, res) => {
    const data = await service.resolve(
      requireAuth(req),
      String(req.params.id),
      req.body as BookingActionData<'RESOLVE'>,
      requestMeta(req),
    );
    res.json({ data });
  };

  return {
    cancel,
    assign,
    unassign,
    candidates,
    accept,
    reject,
    start,
    complete,
    startFor,
    completeFor,
    update,
    confirm,
    dispute,
    resolve,
  };
}

export type BookingActionsController = ReturnType<typeof createBookingActionsController>;
