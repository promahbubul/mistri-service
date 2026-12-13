import { randomBytes, randomUUID } from 'node:crypto';

import { Prisma, type PrismaClient, type User } from '../../db/index.ts';
import {
  LOGIN_LOCK_MINUTES,
  LOGIN_MAX_FAILED_ATTEMPTS,
  type AuthUser,
  type LoginBody,
  type RegisterBody,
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
  env: Pick<Env, 'JWT_ACCESS_SECRET' | 'BCRYPT_COST'>;
  storage: Pick<Storage, 'tryPublicUrl'>;
}

const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'ফোন নম্বর বা পাসওয়ার্ড ভুল');
const invalidSession = () =>
  new AppError(401, 'UNAUTHENTICATED', 'সেশন শেষ হয়ে গেছে, আবার লগইন করুন');
const userBlocked = () =>
  new AppError(403, 'USER_BLOCKED', 'আপনার অ্যাকাউন্ট বন্ধ করা হয়েছে, সাপোর্টে যোগাযোগ করুন');

/** Thrown inside the rotation transaction when another request already used the token. */
class RefreshTokenReused extends Error {}

/** Rotated (not logged out or revoked) within the grace window: a parallel request, not a replay. */
function isRecentRotation(token: { revokedAt: Date; replacedBy: string | null }): boolean {
  return (
    token.replacedBy !== null && Date.now() - token.revokedAt.getTime() < REFRESH_REUSE_GRACE_MS
  );
}

export function createAuthService({ prisma, env, storage }: AuthServiceDeps) {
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

  async function revokeFamily(familyId: string): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  return {
    /** A new session (new token family) for a user, e.g. after a password change. */
    startSession: issueSession,

    /** New CUSTOMER account. Workers apply later through POST /workers/apply. */
    async register(body: RegisterBody, meta: RequestMeta): Promise<Session> {
      const passwordHash = await bcrypt.hash(body.password, env.BCRYPT_COST);
      let user: User;
      try {
        user = await prisma.user.create({
          data: { phone: body.phone, name: body.name, passwordHash, role: 'CUSTOMER' },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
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
