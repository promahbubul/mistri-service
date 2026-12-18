import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

import { Prisma, type PrismaClient, type User } from '../../db/index.ts';
import {
  LOGIN_LOCK_MINUTES,
  LOGIN_MAX_FAILED_ATTEMPTS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_PER_HOUR,
  OTP_RESEND_SECONDS,
  OTP_TTL_MINUTES,
  type AuthUser,
  type OtpPurpose,
  type LoginBody,
  type RegisterBody,
  type ResetPasswordBody,
  type SendOtpBody,
  type SendOtpResponse,
} from '../../contracts/index.ts';
import bcrypt from 'bcryptjs';

import type { Env } from '../../config/env.ts';
import {
  REFRESH_REUSE_GRACE_MS,
  REFRESH_TOKEN_TTL_MS,
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken,
} from '../../lib/tokens.ts';
import { AppError } from '../../shared/app-error.ts';
import type { Storage } from '../../lib/storage.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { SmsService } from '../sms/sms.service.ts';

import { toAuthUser } from './auth-user.ts';

/** What the controller turns into AuthTokensResponse (+ the refresh cookie). */
export interface Session {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  user: AuthUser;
}

export interface AuthServiceDeps {
  prisma: PrismaClient;
  env: Pick<Env, 'JWT_ACCESS_SECRET' | 'BCRYPT_COST' | 'DEFAULT_OTP'>;
  storage: Pick<Storage, 'tryPublicUrl'>;
  /**
   * SMS OTP (decision 0009), as the admin or the env set it. Null, or SMS off: nothing is sent
   * and DEFAULT_OTP works (decision 0007).
   */
  sms?: Pick<SmsService, 'isOn' | 'send' | 'markVerified'> | null;
}

const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'ফোন নম্বর বা পাসওয়ার্ড ভুল');
const invalidSession = () =>
  new AppError(401, 'UNAUTHENTICATED', 'সেশন শেষ হয়ে গেছে, আবার লগইন করুন');
const userBlocked = () =>
  new AppError(403, 'USER_BLOCKED', 'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে, সাপোর্টে যোগাযোগ করুন');

const phoneTaken = () =>
  new AppError(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
const noAccount = () => new AppError(404, 'NOT_FOUND', 'এই নম্বরে কোনো অ্যাকাউন্ট নেই');
const invalidOtp = () =>
  new AppError(400, 'INVALID_OTP', 'OTP ভুল', [{ path: 'body.otp', message: 'OTP ভুল' }]);

const otpExpired = () =>
  new AppError(400, 'INVALID_OTP', 'OTP-র মেয়াদ শেষ, নতুন OTP নিন', [
    { path: 'body.otp', message: 'OTP-র মেয়াদ শেষ, নতুন OTP নিন' },
  ]);
const resendTooSoon = () => new AppError(429, 'OTP_RESEND_TOO_SOON', 'একটু পরে আবার OTP চান');
const smsFailed = () =>
  new AppError(502, 'SMS_SEND_FAILED', 'SMS পাঠানো যায়নি, একটু পরে আবার চেষ্টা করুন');

const OTP_KEEP_MS = 24 * 60 * 60_000;
const SMS_PURPOSE_OF = { REGISTER: 'OTP_REGISTER', RESET_PASSWORD: 'OTP_RESET_PASSWORD' } as const;

/** Thrown inside the rotation transaction when another request already used the token. */
class RefreshTokenReused extends Error {}

/** Rotated (not logged out or revoked) within the grace window: a parallel request, not a replay. */
function isRecentRotation(token: { revokedAt: Date; replacedBy: string | null }): boolean {
  return (
    token.replacedBy !== null && Date.now() - token.revokedAt.getTime() < REFRESH_REUSE_GRACE_MS
  );
}

export function createAuthService({ prisma, env, storage, sms = null }: AuthServiceDeps) {
  // Compared against when the phone is unknown, so both paths take the same time.
  const dummyHash = bcrypt.hashSync(randomBytes(16).toString('hex'), env.BCRYPT_COST);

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

  /** Only an HMAC of the code is stored; phone and purpose are in it, so a code fits one use. */
  const hashOtp = (phone: string, purpose: OtpPurpose, code: string) =>
    createHmac('sha256', env.JWT_ACCESS_SECRET)
      .update(`otp:${phone}:${purpose}:${code}`)
      .digest('hex');

  const sameText = (a: string, b: string) => {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
  };

  /**
   * Without SMS (decision 0007): the one default code, compared in constant time. With SMS
   * (decision 0009): the newest unused code for this phone and purpose, within OTP_TTL_MINUTES
   * and OTP_MAX_ATTEMPTS. A right code is used up; a wrong one counts a try.
   */
  async function checkOtp(phone: string, purpose: OtpPurpose, otp: string): Promise<void> {
    if (!sms || !(await sms.isOn())) {
      if (!sameText(otp, env.DEFAULT_OTP)) throw invalidOtp();
      return;
    }
    const code = await prisma.otpCode.findFirst({
      where: { phone, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!code || code.attempts >= OTP_MAX_ATTEMPTS) throw otpExpired();
    if (!sameText(hashOtp(phone, purpose, otp), code.codeHash)) {
      await prisma.otpCode.update({
        where: { id: code.id },
        data: { attempts: { increment: 1 } },
      });
      throw invalidOtp();
    }
    // Two requests with the same code: only one uses it.
    const used = await prisma.otpCode.updateMany({
      where: { id: code.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (used.count !== 1) throw otpExpired();
    await sms.markVerified(phone, SMS_PURPOSE_OF[purpose]);
  }

  /** A new code by SMS, within OTP_RESEND_SECONDS and OTP_MAX_PER_HOUR per phone. */
  async function sendCode(
    sender: NonNullable<AuthServiceDeps['sms']>,
    phone: string,
    purpose: OtpPurpose,
  ) {
    const now = Date.now();
    await prisma.otpCode.deleteMany({ where: { createdAt: { lt: new Date(now - OTP_KEEP_MS) } } });
    const recent = await prisma.otpCode.findMany({
      where: { phone, createdAt: { gt: new Date(now - 60 * 60_000) } },
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    const last = recent[0]?.createdAt.getTime();
    if (
      recent.length >= OTP_MAX_PER_HOUR ||
      (last !== undefined && now - last < OTP_RESEND_SECONDS * 1000)
    ) {
      throw resendTooSoon();
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const row = await prisma.otpCode.create({
      data: {
        phone,
        purpose,
        codeHash: hashOtp(phone, purpose, code),
        expiresAt: new Date(now + OTP_TTL_MINUTES * 60_000),
      },
    });
    try {
      // BulkSMSBD asks OTP texts to read "Your {Brand} OTP is XXXX".
      await sender.send(phone, `Your Mistri 24/7 OTP is ${code}`, SMS_PURPOSE_OF[purpose]);
    } catch {
      await prisma.otpCode.delete({ where: { id: row.id } });
      throw smsFailed();
    }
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
     * Before sign-up or a forgotten password. Says at once when the phone cannot be used for it.
     * Sends the code by SMS when SMS is on (decision 0009); otherwise the default OTP works.
     */
    async sendOtp(body: SendOtpBody): Promise<SendOtpResponse> {
      const user = await prisma.user.findUnique({
        where: { phone: body.phone },
        select: { id: true },
      });
      if (body.purpose === 'REGISTER' && user) throw phoneTaken();
      if (body.purpose === 'RESET_PASSWORD' && !user) throw noAccount();
      if (!sms || !(await sms.isOn())) return { sent: false };
      await sendCode(sms, body.phone, body.purpose);
      return { sent: true, resendAfterSeconds: OTP_RESEND_SECONDS };
    },

    /**
     * Forgotten password with the OTP, for every role. The new password ends every session and
     * unlocks the account; the user is signed in with a new one.
     */
    async resetPassword(body: ResetPasswordBody, meta: RequestMeta): Promise<Session> {
      const user = await prisma.user.findUnique({ where: { phone: body.phone } });
      if (!user) throw noAccount();
      await checkOtp(body.phone, 'RESET_PASSWORD', body.otp);
      if (user.status === 'BLOCKED') throw userBlocked();
      const passwordHash = await bcrypt.hash(body.newPassword, env.BCRYPT_COST);
      const updated = await prisma.$transaction(async (tx) => {
        await tx.refreshToken.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: 'USER_PASSWORD_RESET_OTP',
            entity: 'User',
            entityId: user.id,
            before: { mustChangePassword: user.mustChangePassword },
            after: { mustChangePassword: false },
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
            lastLoginAt: new Date(),
          },
        });
      });
      return issueSession(updated, meta);
    },

    /** New CUSTOMER account, after the OTP. Workers apply later through POST /workers/apply. */
    async register(body: RegisterBody, meta: RequestMeta): Promise<Session> {
      await checkOtp(body.phone, 'REGISTER', body.otp);
      const passwordHash = await bcrypt.hash(body.password, env.BCRYPT_COST);
      let user: User;
      try {
        user = await prisma.user.create({
          data: { phone: body.phone, name: body.name, passwordHash, role: 'CUSTOMER' },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw phoneTaken();
        }
        throw err;
      }
      return issueSession(user, meta);
    },

    /**
     * Unknown phone and wrong password give the same error (decision 0002).
     * LOGIN_MAX_FAILED_ATTEMPTS wrong passwords in a row lock the account for LOGIN_LOCK_MINUTES.
     */
    async login(body: LoginBody, meta: RequestMeta): Promise<Session> {
      const user = await prisma.user.findUnique({ where: { phone: body.phone } });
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

      // Only after a correct password, so a blocked status does not reveal that the phone exists.
      if (user.status === 'BLOCKED') throw userBlocked();

      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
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
