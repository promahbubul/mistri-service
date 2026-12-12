import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import type { EmailOtp, PrismaClient } from '@mistri/db';
import {
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_PER_DAY,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  type OtpPurpose,
} from '@mistri/shared';

import { AppError } from '../../shared/app-error.ts';

const DAY_MS = 24 * 60 * 60_000;

/** A code just created. `code` is plain only here, to put in the email; the database has an HMAC. */
export interface IssuedOtp {
  id: string;
  code: string;
  expiresAt: Date;
  resendAvailableAt: Date;
}

export interface IssueOtpInput {
  userId: string;
  purpose: OtpPurpose;
  /** LOGIN_2FA only: the hash of the challengeToken the client holds. */
  challengeHash?: string;
  /** False for a fresh login: a new password check is not a resend. The daily limit still applies. */
  enforceCooldown?: boolean;
}

export interface OtpServiceDeps {
  prisma: PrismaClient;
  /** HMAC key for codes and challenge tokens (the API's JWT secret, with its own prefix). */
  secret: string;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

export const otpInvalid = () => new AppError(400, 'OTP_INVALID', 'কোডটি সঠিক নয়');
export const otpExpired = () => new AppError(400, 'OTP_EXPIRED', 'কোডের মেয়াদ শেষ, নতুন কোড নিন');
const otpTooManyAttempts = () =>
  new AppError(429, 'OTP_TOO_MANY_ATTEMPTS', 'অনেকবার ভুল কোড দেওয়া হয়েছে, নতুন কোড নিন');

/**
 * Email OTPs (decision 0007): OTP_LENGTH digits, valid OTP_TTL_MINUTES, OTP_MAX_ATTEMPTS wrong
 * tries, one new code per OTP_RESEND_COOLDOWN_SECONDS and at most OTP_MAX_PER_DAY a day for each
 * user and purpose. A new code cancels the older ones of the same purpose.
 */
export function createOtpService({ prisma, secret, now = () => new Date() }: OtpServiceDeps) {
  function hmac(value: string): string {
    return createHmac('sha256', secret).update(value).digest('hex');
  }

  /** Bound to user and purpose, so a code can never be used for another account or flow. */
  function hashCode(userId: string, purpose: OtpPurpose, code: string): string {
    return hmac(`otp:v1:${userId}:${purpose}:${code}`);
  }

  function hashChallenge(token: string): string {
    return hmac(`otp-challenge:v1:${token}`);
  }

  function generateCode(): string {
    return String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
  }

  /**
   * Check `code` against `row` and use it up. Wrong codes are counted in the database, so
   * parallel guesses are all counted; the last allowed wrong try kills the code.
   */
  async function consume(row: EmailOtp, code: string): Promise<EmailOtp> {
    if (row.consumedAt || row.expiresAt <= now()) throw otpExpired();
    if (row.attempts >= OTP_MAX_ATTEMPTS) throw otpTooManyAttempts();

    const expected = Buffer.from(row.codeHash, 'hex');
    const given = Buffer.from(hashCode(row.userId, row.purpose, code), 'hex');
    if (!timingSafeEqual(expected, given)) {
      const { attempts } = await prisma.emailOtp.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
        select: { attempts: true },
      });
      throw attempts >= OTP_MAX_ATTEMPTS ? otpTooManyAttempts() : otpInvalid();
    }
    // Conditional: of two parallel requests with the right code, only one wins.
    const { count } = await prisma.emailOtp.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: now() },
    });
    if (count === 0) throw otpExpired();
    return row;
  }

  return {
    /** A random token for the 2FA step of login; only its hash is stored. */
    newChallengeToken(): { token: string; hash: string } {
      const token = randomBytes(32).toString('base64url');
      return { token, hash: hashChallenge(token) };
    },

    hashChallenge,

    /** Throws 429 OTP_RESEND_TOO_SOON or OTP_DAILY_LIMIT before anything is stored. */
    async issue({
      userId,
      purpose,
      challengeHash,
      enforceCooldown = true,
    }: IssueOtpInput): Promise<IssuedOtp> {
      const at = now();
      const dayAgo = new Date(at.getTime() - DAY_MS);
      const recent = await prisma.emailOtp.findMany({
        where: { userId, purpose, createdAt: { gte: dayAgo } },
        select: { createdAt: true },
        orderBy: { createdAt: 'desc' },
      });
      const latest = recent[0];
      const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
      if (enforceCooldown && latest && at.getTime() - latest.createdAt.getTime() < cooldownMs) {
        const seconds = Math.ceil((latest.createdAt.getTime() + cooldownMs - at.getTime()) / 1000);
        throw new AppError(
          429,
          'OTP_RESEND_TOO_SOON',
          `${seconds} সেকেন্ড পরে আবার কোড চাইতে পারবেন`,
        );
      }
      if (recent.length >= OTP_MAX_PER_DAY) {
        throw new AppError(
          429,
          'OTP_DAILY_LIMIT',
          'আজ অনেকবার কোড চাওয়া হয়েছে, কাল আবার চেষ্টা করুন',
        );
      }

      const code = generateCode();
      const expiresAt = new Date(at.getTime() + OTP_TTL_MINUTES * 60_000);
      const [, , created] = await prisma.$transaction([
        // Rows older than a day no longer count for the daily limit.
        prisma.emailOtp.deleteMany({ where: { userId, purpose, createdAt: { lt: dayAgo } } }),
        // Older codes stop working; a 2FA resend moves the challenge to the new row.
        prisma.emailOtp.updateMany({
          where: { userId, purpose, consumedAt: null },
          data: { consumedAt: at, challengeHash: null },
        }),
        prisma.emailOtp.create({
          data: {
            userId,
            purpose,
            codeHash: hashCode(userId, purpose, code),
            challengeHash: challengeHash ?? null,
            expiresAt,
            createdAt: at,
          },
        }),
      ]);
      return {
        id: created.id,
        code,
        expiresAt,
        resendAvailableAt: new Date(at.getTime() + cooldownMs),
      };
    },

    /** The user's latest code for `purpose`. */
    async verifyForUser(userId: string, purpose: OtpPurpose, code: string): Promise<EmailOtp> {
      const row = await prisma.emailOtp.findFirst({
        where: { userId, purpose, consumedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      if (!row) throw otpExpired();
      return consume(row, code);
    },

    /** The live LOGIN_2FA row for this challenge, or null when there is none. */
    async findChallenge(challengeHash: string): Promise<EmailOtp | null> {
      const row = await prisma.emailOtp.findUnique({ where: { challengeHash } });
      if (!row || row.purpose !== 'LOGIN_2FA' || row.consumedAt || row.expiresAt <= now()) {
        return null;
      }
      return row;
    },

    consume,
  };
}

export type OtpService = ReturnType<typeof createOtpService>;
