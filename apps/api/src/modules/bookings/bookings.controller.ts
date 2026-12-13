import type {
  AdminListBookingsQuery,
  CreateBookingData,
  ListBookingsQuery,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import { requireAuth } from '../../middlewares/authenticate.ts';

import type { BookingsService } from './bookings.service.ts';

export function createBookingsController(service: BookingsService) {
  const create: RequestHandler = async (req, res) => {
    const data = await service.create(requireAuth(req), req.body as CreateBookingData);
    res.status(201).json({ data });
  };

  const list: RequestHandler = async (req, res) => {
    const { items, nextCursor } = await service.list(
      requireAuth(req),
      req.query as unknown as ListBookingsQuery,
    );
    res.json({ data: items, meta: { nextCursor } });
  };

  const get: RequestHandler = async (req, res) => {
    res.json({ data: await service.get(requireAuth(req), String(req.params.id)) });
  };

  const adminList: RequestHandler = async (req, res) => {
    const { items, nextCursor } = await service.adminList(
      req.query as unknown as AdminListBookingsQuery,
    );
    res.json({ data: items, meta: { nextCursor } });
  };

  return { create, list, get, adminList };
}

export type BookingsController = ReturnType<typeof createBookingsController>;
