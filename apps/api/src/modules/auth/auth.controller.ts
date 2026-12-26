import type {
  AuthTokensResponse,
  LoginBody,
  LogoutBody,
  RefreshBody,
  RegisterBody,
  ResetPasswordBody,
  SendOtpBody,
} from '../../contracts/index.ts';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';

import type { Env } from '../../config/env.ts';
import { REFRESH_TOKEN_TTL_MS } from '../../lib/tokens.ts';
import { AppError } from '../../shared/app-error.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { AuthService, Session } from './auth.service.ts';

export const REFRESH_COOKIE = 'mistri_rt';
/** Mobile apps send this header and get the refresh token in the body (they keep it in SecureStore). */
const MOBILE_CLIENT_HEADER = 'x-client';

export function cookieOptions(env: Pick<Env, 'NODE_ENV'>): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
  };
}

function isMobile(req: Request): boolean {
  return req.get(MOBILE_CLIENT_HEADER) === 'mobile';
}

/** Mobile sends the token in the body; web relies on the httpOnly cookie. */
function refreshTokenFrom(req: Request): string | undefined {
  const body = req.body as RefreshBody | LogoutBody;
  const cookie: unknown = req.cookies?.[REFRESH_COOKIE];
  return body.refreshToken ?? (typeof cookie === 'string' && cookie ? cookie : undefined);
}

/** Write a session as AuthTokensResponse: refresh token in the cookie, and in the body for mobile. */
export function sendSession(
  req: Request,
  res: Response,
  session: Session,
  status: number,
  env: Pick<Env, 'NODE_ENV'>,
): void {
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    ...cookieOptions(env),
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
  const data: AuthTokensResponse = {
    accessToken: session.accessToken,
    accessTokenExpiresAt: session.accessTokenExpiresAt,
    user: session.user,
    ...(isMobile(req) ? { refreshToken: session.refreshToken } : {}),
  };
  res.status(status).json({ data });
}

export function createAuthController(service: AuthService, env: Pick<Env, 'NODE_ENV'>) {
  const register: RequestHandler = async (req, res) => {
    const session = await service.register(req.body as RegisterBody, requestMeta(req));
    sendSession(req, res, session, 201, env);
  };

  const sendOtp: RequestHandler = async (req, res) => {
    res.json({ data: await service.sendOtp(req.body as SendOtpBody, requestMeta(req)) });
  };

  const resetPassword: RequestHandler = async (req, res) => {
    const session = await service.resetPassword(req.body as ResetPasswordBody, requestMeta(req));
    sendSession(req, res, session, 200, env);
  };

  const login: RequestHandler = async (req, res) => {
    const session = await service.login(req.body as LoginBody, requestMeta(req));
    sendSession(req, res, session, 200, env);
  };

  const refresh: RequestHandler = async (req, res) => {
    const token = refreshTokenFrom(req);
    if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'আবার লগইন করুন');
    const session = await service.refresh(token, requestMeta(req));
    sendSession(req, res, session, 200, env);
  };

  const logout: RequestHandler = async (req, res) => {
    await service.logout(refreshTokenFrom(req));
    res.clearCookie(REFRESH_COOKIE, cookieOptions(env));
    res.status(204).end();
  };

  return { sendOtp, register, resetPassword, login, refresh, logout };
}
