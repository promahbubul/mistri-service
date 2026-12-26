import type { PrismaClient } from '../db/index.ts';
import type { Role } from '../contracts/index.ts';
import type { Request, RequestHandler } from 'express';

import type { Env } from '../config/env.ts';
import { verifyAccessToken } from '../lib/tokens.ts';
import { AppError } from '../shared/app-error.ts';
import type { AuthContext } from '../shared/auth-context.ts';

export interface AuthenticateDeps {
  prisma: PrismaClient;
  env: Pick<Env, 'JWT_ACCESS_SECRET'>;
}

export interface AuthenticateOptions {
  /** Routes a user with mustChangePassword may still use (/me, /me/password). Default false. */
  allowMustChangePassword?: boolean;
}

const unauthenticated = () => new AppError(401, 'UNAUTHENTICATED', 'আগে লগইন করুন');

/**
 * Requires `Authorization: Bearer <access token>`. Loads the user on every request, so blocking
 * a user or changing their role takes effect at once (a primary-key lookup, cheap).
 */
export function createAuthenticate({ prisma, env }: AuthenticateDeps) {
  return function authenticate(options: AuthenticateOptions = {}): RequestHandler {
    return async (req, _res, next) => {
      const header = req.get('authorization');
      const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token) throw unauthenticated();

      const userId = await verifyAccessToken(token, env.JWT_ACCESS_SECRET);
      if (!userId) throw unauthenticated();

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, status: true, mustChangePassword: true },
      });
      // A deleted account has no session left: 401, so the apps sign out.
      if (!user || user.status === 'DELETED') throw unauthenticated();
      if (user.status === 'BLOCKED') {
        throw new AppError(
          403,
          'USER_BLOCKED',
          'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে, সাপোর্টে যোগাযোগ করুন',
        );
      }
      if (user.mustChangePassword && !options.allowMustChangePassword) {
        throw new AppError(403, 'FORBIDDEN', 'আগে একটা নতুন পাসওয়ার্ড দিন');
      }

      req.auth = {
        userId: user.id,
        role: user.role,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
      };
      next();
    };
  };
}

export type Authenticate = ReturnType<typeof createAuthenticate>;

/** Use after authenticate(). 403 unless the user has one of `roles`. Ownership is checked in services. */
export function authorize(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw unauthenticated();
    if (!roles.includes(req.auth.role)) {
      throw new AppError(403, 'FORBIDDEN', 'এই কাজের অনুমতি আপনার নেই');
    }
    next();
  };
}

/** The signed-in user in a controller behind authenticate(). */
export function requireAuth(req: Request): AuthContext {
  if (!req.auth) throw unauthenticated();
  return req.auth;
}
