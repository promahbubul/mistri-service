import type {
  AuthTokensResponse,
  ForgotPasswordBody,
  Login2faBody,
  LoginBody,
  LogoutBody,
  OtpSentResponse,
  RefreshBody,
  RegisterBody,
  ResendOtpBody,
  ResetPasswordBody,
  TwoFactorChallenge,
  TwoFactorChallengeBody,
  VerifyEmailBody,
} from '@mistri/shared';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';

import type { Env } from '../../config/env.ts';
import { REFRESH_TOKEN_TTL_MS } from '../../lib/tokens.ts';
import { AppError } from '../../shared/app-error.ts';
import { requestMeta } from '../../shared/request-meta.ts';

import type { AuthService, Session } from './auth.service.ts';

export const REFRESH_COOKIE = 'mistri_rt';
/** Mobile apps send this header and get the refresh token in the body (they keep it in SecureStore). */
const MOBILE_CLIENT_HEADER = 'x-client';

function cookieOptions(env: Pick<Env, 'NODE_ENV'>): CookieOptions {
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
  /** No session yet: the account works once the emailed code is entered. */
  const register: RequestHandler = async (req, res) => {
    const data: OtpSentResponse = await service.register(req.body as RegisterBody);
    res.status(201).json({ data });
  };

  const verifyEmail: RequestHandler = async (req, res) => {
    const session = await service.verifyEmail(req.body as VerifyEmailBody, requestMeta(req));
    sendSession(req, res, session, 200, env);
  };

  const resendOtp: RequestHandler = async (req, res) => {
    const data: OtpSentResponse = await service.resendOtp(req.body as ResendOtpBody);
    res.json({ data });
  };

  /** AuthTokensResponse, or TwoFactorChallenge when the user has 2FA on. */
  const login: RequestHandler = async (req, res) => {
    const result = await service.login(req.body as LoginBody, requestMeta(req));
    if (result.kind === 'session') {
      sendSession(req, res, result.session, 200, env);
      return;
    }
    const data: TwoFactorChallenge = result.challenge;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data });
  };

  const loginTwoFactor: RequestHandler = async (req, res) => {
    const session = await service.loginTwoFactor(req.body as Login2faBody, requestMeta(req));
    sendSession(req, res, session, 200, env);
  };

  const resendTwoFactor: RequestHandler = async (req, res) => {
    const data: OtpSentResponse = await service.resendTwoFactor(req.body as TwoFactorChallengeBody);
    res.json({ data });
  };

  const forgotPassword: RequestHandler = async (req, res) => {
    const data: OtpSentResponse = await service.forgotPassword(req.body as ForgotPasswordBody);
    res.json({ data });
  };

  /** Responds like login: every other session is gone, this device gets new tokens. */
  const resetPassword: RequestHandler = async (req, res) => {
    const session = await service.resetPassword(req.body as ResetPasswordBody, requestMeta(req));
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

  return {
    register,
    verifyEmail,
    resendOtp,
    login,
    loginTwoFactor,
    resendTwoFactor,
    forgotPassword,
    resetPassword,
    refresh,
    logout,
  };
}
