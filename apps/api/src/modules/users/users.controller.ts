import type {
  AdminCreateCustomerBody,
  AdminCreateCustomerResponse,
  AdminCustomer,
  AdminListCustomersQuery,
  AdminUpdateCustomerBody,
  AdminResetPasswordBody,
  AdminResetPasswordResponse,
  ChangePasswordBody,
  DeleteMeBody,
  MeResponse,
  UpdateMeBody,
} from '../../contracts/index.ts';
import type { RequestHandler } from 'express';

import type { Env } from '../../config/env.ts';
import { requireAuth } from '../../middlewares/authenticate.ts';
import { requestMeta } from '../../shared/request-meta.ts';
import { cookieOptions, REFRESH_COOKIE, sendSession } from '../auth/auth.controller.ts';

import type { UsersService } from './users.service.ts';

export function createUsersController(service: UsersService, env: Pick<Env, 'NODE_ENV'>) {
  const getMe: RequestHandler = async (req, res) => {
    const data: MeResponse = await service.getMe(requireAuth(req).userId);
    res.json({ data });
  };

  const updateMe: RequestHandler = async (req, res) => {
    const data: MeResponse = await service.updateMe(
      requireAuth(req).userId,
      req.body as UpdateMeBody,
    );
    res.json({ data });
  };

  /** Responds like login: new tokens for this device, every other session is gone. */
  const changePassword: RequestHandler = async (req, res) => {
    const session = await service.changePassword(
      requireAuth(req).userId,
      req.body as ChangePasswordBody,
      requestMeta(req),
    );
    sendSession(req, res, session, 200, env);
  };

  /** 204; the web's refresh cookie is cleared too. */
  const deleteMe: RequestHandler = async (req, res) => {
    await service.deleteMe(requireAuth(req).userId, req.body as DeleteMeBody, requestMeta(req));
    res.clearCookie(REFRESH_COOKIE, cookieOptions(env));
    res.status(204).end();
  };

  const adminListCustomers: RequestHandler = async (req, res) => {
    const { items, nextCursor } = await service.listCustomers(
      req.query as unknown as AdminListCustomersQuery,
    );
    const data: AdminCustomer[] = items;
    res.json({ data, meta: { nextCursor } });
  };

  const adminResetPassword: RequestHandler = async (req, res) => {
    const data: AdminResetPasswordResponse = await service.adminResetPassword(
      requireAuth(req),
      String(req.params.id),
      req.body as AdminResetPasswordBody,
      requestMeta(req),
    );
    // The temporary password must not be kept by any cache.
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data });
  };

  const adminGetCustomer: RequestHandler = async (req, res) => {
    const data: AdminCustomer = await service.adminGetCustomer(String(req.params.id));
    res.json({ data });
  };

  const adminUpdateCustomer: RequestHandler = async (req, res) => {
    const data: AdminCustomer = await service.adminUpdateCustomer(
      requireAuth(req),
      String(req.params.id),
      req.body as AdminUpdateCustomerBody,
      requestMeta(req),
    );
    res.json({ data });
  };

  const adminCreateCustomer: RequestHandler = async (req, res) => {
    const data: AdminCreateCustomerResponse = await service.adminCreateCustomer(
      requireAuth(req).userId,
      req.body as AdminCreateCustomerBody,
      requestMeta(req),
    );
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ data });
  };

  return {
    getMe,
    updateMe,
    changePassword,
    deleteMe,
    adminListCustomers,
    adminResetPassword,
    adminCreateCustomer,
    adminGetCustomer,
    adminUpdateCustomer,
  };
}
