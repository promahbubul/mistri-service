import { randomBytes, randomUUID } from 'node:crypto';

import { Prisma, type PrismaClient, type User } from '@mistri/db';
import {
  LOGIN_LOCK_MINUTES,
  LOGIN_MAX_FAILED_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  otpEmailMessage,
  type AuthUser,
  type ForgotPasswordBody,
  type Login2faBody,
  type LoginBody,
  type OtpPurpose,
  type OtpSentResponse,
  type RegisterBody,
  type ResendOtpBody,
  type ResetPasswordBody,
  type TwoFactorChallenge,
  type TwoFactorChallengeBody,
  type VerifyEmailBody,
} from '@mistri/shared';
import bcrypt from 'bcryptjs';

import type { Env } from '../../config/env.ts';
import {
  REFRESH_REUSE_GRACE_MS,
  REFRESH_TOKEN_TTL_MS,
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken,
} from '../../lib/tokens.ts';
import type { Mailer } from '../../lib/mailer.ts';
import { AppError } from '../../shared/app-error.ts';
import type { Storage } from '../../lib/storage.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';

import { toAuthUser } from './auth-user.ts';
import { createOtpService, otpInvalid, type IssuedOtp } from './otp.service.ts';

/** What the controller turns into AuthTokensResponse (+ the refresh cookie). */
export interface Session {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  user: AuthUser;
}

/** Login either signs in or, with 2FA on, asks for the code just emailed. */
export type LoginResult =
  { kind: 'session'; session: Session } | { kind: 'twoFactor'; challenge: TwoFactorChallenge };

export interface AuthServiceDeps {
  prisma: PrismaClient;
  env: Pick<Env, 'JWT_ACCESS_SECRET' | 'BCRYPT_COST'>;
  storage: Pick<Storage, 'tryPublicUrl'>;
  mailer: Mailer;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

const invalidCredentials = () => new AppError(401, 'INVALID_CREDENTIALS', 'ইমেইল বা পাসওয়ার্ড ভুল');
const challengeInvalid = () =>
  new AppError(401, 'TWO_FACTOR_CHALLENGE_INVALID', 'যাচাইয়ের সময় শেষ হয়ে গেছে, আবার লগইন করুন');
const invalidSession = () =>
  new AppError(401, 'UNAUTHENTICATED', 'সেশন শেষ হয়ে গেছে, আবার লগইন করুন');
const userBlocked = () =>
  new AppError(403, 'USER_BLOCKED', 'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে, সাপোর্টে যোগাযোগ করুন');
const emailTaken = () =>
  new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'এই ইমেইলে আগেই অ্যাকাউন্ট আছে');
const phoneTaken = () =>
  new AppError(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');

/** Thrown inside the rotation transaction when another request already used the token. */
class RefreshTokenReused extends Error {}

/** Rotated (not logged out or revoked) within the grace window: a parallel request, not a replay. */
function isRecentRotation(token: { revokedAt: Date; replacedBy: string | null }): boolean {
  return (
    token.replacedBy !== null && Date.now() - token.revokedAt.getTime() < REFRESH_REUSE_GRACE_MS
  );
}

function toOtpSent(email: string, issued: Pick<IssuedOtp, 'expiresAt' | 'resendAvailableAt'>) {
  return {
    email,
    expiresAt: issued.expiresAt.toISOString(),
    resendAvailableAt: issued.resendAvailableAt.toISOString(),
  } satisfies OtpSentResponse;
}

export function createAuthService({
  prisma,
  env,
  storage,
  mailer,
  now = () => new Date(),
}: AuthServiceDeps) {
  // Compared against when the email is unknown, so both paths take the same time.
  const dummyHash = bcrypt.hashSync(randomBytes(16).toString('hex'), env.BCRYPT_COST);
  const otp = createOtpService({ prisma, secret: env.JWT_ACCESS_SECRET, now });

  /**
   * What forgot-password and resend answer for an email without an account (or one that needs
   * no code), so the answer does not tell whether the address is registered.
   */
  function pretendSent(email: string): OtpSentResponse {
    const at = now().getTime();
    return toOtpSent(email, {
      expiresAt: new Date(at + OTP_TTL_MINUTES * 60_000),
      resendAvailableAt: new Date(at + OTP_RESEND_COOLDOWN_SECONDS * 1000),
    });
  }

  /** Create a code and email it. If the email fails, the code is removed so a resend is not held back. */
  async function sendCode(
    user: { id: string; email: string },
    purpose: OtpPurpose,
    options: { challengeHash?: string; enforceCooldown?: boolean } = {},
  ): Promise<IssuedOtp> {
    const issued = await otp.issue({ userId: user.id, purpose, ...options });
    try {
      await mailer.send({
        to: user.email,
        ...otpEmailMessage(purpose, issued.code, OTP_TTL_MINUTES),
      });
    } catch (err) {
      await prisma.emailOtp.deleteMany({ where: { id: issued.id } });
      throw err;
    }
    return issued;
  }

  async function findByEmail(email: string): Promise<(User & { email: string }) | null> {
    const user = await prisma.user.findUnique({ where: { email } });
    return user?.email ? { ...user, email: user.email } : null;
  }

  async function issueSession(user: User, meta: RequestMeta, familyId?: string): Promise<Session> {
    const refreshToken = generateRefreshToken();
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId: familyId ?? randomUUID(),
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
    });
    return buildSession(user, refreshToken);
  }

  async function buildSession(user: User, refreshToken: string): Promise<Session> {
    const access = await signAccessToken(
      { userId: user.id, role: user.role },
      env.JWT_ACCESS_SECRET,
    );
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt.toISOString(),
      refreshToken,
      user: toAuthUser(user, storage),
    };
  }

  async function revokeFamily(familyId: string): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  return {
    /** A new session (new token family) for a user, e.g. after a password change. */
    startSession: issueSession,

    /**
     * New CUSTOMER account, not usable until the emailed SIGNUP code is entered
     * (POST /auth/verify-email). Registering again with an unverified email replaces its details
     * and sends a new code. Workers apply later through POST /workers/apply.
     */
    async register(body: RegisterBody): Promise<OtpSentResponse> {
      const existing = await findByEmail(body.email);
      if (existing?.emailVerifiedAt) throw emailTaken();
      const phoneOwner = await prisma.user.findUnique({
        where: { phone: body.phone },
        select: { id: true },
      });
      if (phoneOwner && phoneOwner.id !== existing?.id) throw phoneTaken();

      const passwordHash = await bcrypt.hash(body.password, env.BCRYPT_COST);
      let user: User;
      try {
        user = existing
          ? await prisma.user.update({
              where: { id: existing.id },
              data: { phone: body.phone, name: body.name, passwordHash },
            })
          : await prisma.user.create({
              data: {
                email: body.email,
                phone: body.phone,
                name: body.name,
                passwordHash,
                role: 'CUSTOMER',
              },
            });
      } catch (err) {
        // Another registration with the same email or phone won the race.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          const owner = await prisma.user.findUnique({
            where: { phone: body.phone },
            select: { id: true },
          });
          throw owner && owner.id !== existing?.id ? phoneTaken() : emailTaken();
        }
        throw err;
      }
      const issued = await sendCode({ id: user.id, email: body.email }, 'SIGNUP');
      return toOtpSent(body.email, issued);
    },

    /** The SIGNUP code activates the account and signs the user in. */
    async verifyEmail(body: VerifyEmailBody, meta: RequestMeta): Promise<Session> {
      const user = await findByEmail(body.email);
      // Unknown or already verified: the same answer as a wrong code.
      if (!user || user.emailVerifiedAt) throw otpInvalid();
      await otp.verifyForUser(user.id, 'SIGNUP', body.code);
      if (user.status === 'BLOCKED') throw userBlocked();
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: now(), lastLoginAt: now() },
      });
      return issueSession(updated, meta);
    },

    /** A new SIGNUP or PASSWORD_RESET code. Emails that need none get the same answer. */
    async resendOtp(body: ResendOtpBody): Promise<OtpSentResponse> {
      const user = await findByEmail(body.email);
      if (!user || user.status === 'BLOCKED') return pretendSent(body.email);
      if (body.purpose === 'SIGNUP' && user.emailVerifiedAt) return pretendSent(body.email);
      return toOtpSent(body.email, await sendCode(user, body.purpose));
    },

    /**
     * Unknown email and wrong password give the same error (decision 0007).
     * LOGIN_MAX_FAILED_ATTEMPTS wrong passwords in a row lock the account for LOGIN_LOCK_MINUTES.
     * With 2FA on, a correct password only emails a LOGIN_2FA code (POST /auth/login/2fa).
     */
    async login(body: LoginBody, meta: RequestMeta): Promise<LoginResult> {
      const user = await findByEmail(body.email);
      if (!user?.passwordHash) {
        await bcrypt.compare(body.password, dummyHash);
        throw invalidCredentials();
      }
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        throw new AppError(
          429,
          'ACCOUNT_LOCKED',
          `অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। ${LOGIN_LOCK_MINUTES} মিনিট পরে আবার চেষ্টা করুন`,
        );
      }

      if (!(await bcrypt.compare(body.password, user.passwordHash))) {
        // Increment in the database so parallel attempts are all counted.
        const { failedLoginCount } = await prisma.user.update({
          where: { id: user.id },
          data: { failedLoginCount: { increment: 1 } },
          select: { failedLoginCount: true },
        });
        if (failedLoginCount >= LOGIN_MAX_FAILED_ATTEMPTS) {
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginCount: 0,
              lockedUntil: new Date(Date.now() + LOGIN_LOCK_MINUTES * 60_000),
            },
          });
        }
        throw invalidCredentials();
      }

      // Only after a correct password, so these do not reveal that the email exists.
      if (user.status === 'BLOCKED') throw userBlocked();
      if (!user.emailVerifiedAt) {
        throw new AppError(
          403,
          'EMAIL_NOT_VERIFIED',
          'ইমেইল যাচাই করা হয়নি। ইমেইলে পাঠানো কোড দিয়ে যাচাই করুন',
        );
      }

      if (user.twoFactorEnabled) {
        await prisma.user.update({
          where: { id: user.id },
          data: { failedLoginCount: 0, lockedUntil: null },
        });
        const challenge = otp.newChallengeToken();
        // A new password check is not a resend: no cooldown, the daily limit still applies.
        const issued = await sendCode(user, 'LOGIN_2FA', {
          challengeHash: challenge.hash,
          enforceCooldown: false,
        });
        return {
          kind: 'twoFactor',
          challenge: {
            twoFactorRequired: true,
            challengeToken: challenge.token,
            ...toOtpSent(user.email, issued),
          },
        };
      }

      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now() },
      });
      return { kind: 'session', session: await issueSession(updated, meta) };
    },

    /** Second step of login: the emailed code for this challenge. Too many wrong codes end it. */
    async loginTwoFactor(body: Login2faBody, meta: RequestMeta): Promise<Session> {
      const row = await otp.findChallenge(otp.hashChallenge(body.challengeToken));
      if (!row) throw challengeInvalid();
      await otp.consume(row, body.code);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: row.userId } });
      if (user.status === 'BLOCKED') throw userBlocked();
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: now() },
      });
      return issueSession(updated, meta);
    },

    /** A new code for the same challenge; the old code stops working. */
    async resendTwoFactor(body: TwoFactorChallengeBody): Promise<OtpSentResponse> {
      const row = await otp.findChallenge(otp.hashChallenge(body.challengeToken));
      if (!row?.challengeHash) throw challengeInvalid();
      const user = await prisma.user.findUniqueOrThrow({ where: { id: row.userId } });
      if (!user.email) throw challengeInvalid();
      const issued = await sendCode({ id: user.id, email: user.email }, 'LOGIN_2FA', {
        challengeHash: row.challengeHash,
      });
      return toOtpSent(user.email, issued);
    },

    /** Always the same answer, whether or not the email has an account. */
    async forgotPassword(body: ForgotPasswordBody): Promise<OtpSentResponse> {
      const user = await findByEmail(body.email);
      if (!user || user.status === 'BLOCKED') return pretendSent(body.email);
      return toOtpSent(body.email, await sendCode(user, 'PASSWORD_RESET'));
    },

    /**
     * The PASSWORD_RESET code sets a new password: every session ends, the lock and
     * mustChangePassword are cleared, and this device is signed in. The code also proves the
     * email, so an unverified account becomes verified.
     */
    async resetPassword(body: ResetPasswordBody, meta: RequestMeta): Promise<Session> {
      const user = await findByEmail(body.email);
      if (!user) throw otpInvalid();
      await otp.verifyForUser(user.id, 'PASSWORD_RESET', body.code);
      if (user.status === 'BLOCKED') throw userBlocked();

      const passwordHash = await bcrypt.hash(body.newPassword, env.BCRYPT_COST);
      const updated = await prisma.$transaction(async (tx) => {
        await tx.refreshToken.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: now() },
        });
        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: 'USER_PASSWORD_RESET_BY_EMAIL',
            entity: 'User',
            entityId: user.id,
            before: { mustChangePassword: user.mustChangePassword, lockedUntil: user.lockedUntil },
            after: { mustChangePassword: false, lockedUntil: null },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return tx.user.update({
          where: { id: user.id },
          data: {
            passwordHash,
            mustChangePassword: false,
            failedLoginCount: 0,
            lockedUntil: null,
            emailVerifiedAt: user.emailVerifiedAt ?? now(),
            lastLoginAt: now(),
          },
        });
      });
      return issueSession(updated, meta);
    },

    /**
     * Rotate: the old token is revoked and a new one issued in the same family.
     * Presenting an already revoked token means it was stolen or replayed: the whole family is
     * revoked. Exception: a token rotated within REFRESH_REUSE_GRACE_MS is only refused, so two
     * tabs refreshing at once do not sign the user out.
     */
    async refresh(refreshToken: string, meta: RequestMeta): Promise<Session> {
      const stored = await prisma.refreshToken.findUnique({
        where: { tokenHash: hashRefreshToken(refreshToken) },
        include: { user: true },
      });
      if (!stored) throw invalidSession();
      if (stored.revokedAt) {
        if (!isRecentRotation({ revokedAt: stored.revokedAt, replacedBy: stored.replacedBy })) {
          await revokeFamily(stored.familyId);
        }
        throw invalidSession();
      }
      if (stored.expiresAt <= new Date()) throw invalidSession();
      if (stored.user.status === 'BLOCKED') {
        await revokeFamily(stored.familyId);
        throw userBlocked();
      }

      const next = generateRefreshToken();
      try {
        await prisma.$transaction(async (tx) => {
          const created = await tx.refreshToken.create({
            data: {
              userId: stored.userId,
              familyId: stored.familyId,
              tokenHash: hashRefreshToken(next),
              expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          // Conditional update: of two parallel refreshes with the same token, only one wins.
          const { count } = await tx.refreshToken.updateMany({
            where: { id: stored.id, revokedAt: null },
            data: { revokedAt: new Date(), replacedBy: created.id },
          });
          if (count === 0) throw new RefreshTokenReused();
        });
      } catch (err) {
        // Another request revoked it a moment ago (a parallel refresh, logout or password change):
        // refuse this one, keep the family.
        if (err instanceof RefreshTokenReused) throw invalidSession();
        throw err;
      }
      return buildSession(stored.user, next);
    },

    /** Revoke this one session. Unknown or already revoked tokens are ignored. */
    async logout(refreshToken: string | undefined): Promise<void> {
      if (!refreshToken) return;
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashRefreshToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
