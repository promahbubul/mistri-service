import { randomInt } from 'node:crypto';

import type { PrismaClient } from '@mistri/db';
import type {
  AuthUser,
  ChangePasswordBody,
  UpdateMeBody,
  UpdateTwoFactorBody,
} from '@mistri/shared';
import bcrypt from 'bcryptjs';
import type { Logger } from 'pino';

import type { Env } from '../../config/env.ts';
import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import { toAuthUser } from '../auth/auth-user.ts';
import type { AuthService, Session } from '../auth/auth.service.ts';

export interface UsersServiceDeps {
  prisma: PrismaClient;
  env: Pick<Env, 'BCRYPT_COST'>;
  auth: AuthService;
  storage: Pick<Storage, 'verifyUpload' | 'destroy' | 'tryPublicUrl'>;
  logger: Logger;
}

/** No 0/O, 1/l/I: the admin reads it out over the phone. */
const TEMP_PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TEMP_PASSWORD_LENGTH = 10;

function generateTemporaryPassword(): string {
  let password = '';
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) {
    password += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
  }
  return password;
}

const userNotFound = () => new AppError(404, 'NOT_FOUND', 'ইউজার পাওয়া যায়নি');

/** 400, not 401: a 401 would make the apps drop the session and refresh. */
const wrongPassword = (path: string) =>
  new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
    { path, message: 'বর্তমান পাসওয়ার্ড ভুল' },
  ]);

export function createUsersService({ prisma, env, auth, storage, logger }: UsersServiceDeps) {
  async function findUser(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw userNotFound();
    return user;
  }

  return {
    async getMe(userId: string): Promise<AuthUser> {
      return toAuthUser(await findUser(userId), storage);
    },

    /**
     * A new avatarKey must be this user's AVATAR upload, really stored and within the limits
     * (storage.verifyUpload). The old avatar file is deleted once the new one is saved.
     */
    async updateMe(userId: string, body: UpdateMeBody): Promise<AuthUser> {
      const current = await findUser(userId);
      if (body.avatarKey !== undefined && body.avatarKey !== current.avatarKey) {
        await storage.verifyUpload(body.avatarKey, 'AVATAR', userId, 'body.avatarKey');
      }
      const user = await prisma.user.update({
        where: { id: userId },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.avatarKey !== undefined ? { avatarKey: body.avatarKey } : {}),
        },
      });
      const oldAvatar = current.avatarKey;
      if (oldAvatar && oldAvatar !== user.avatarKey) {
        // The profile is already saved: a failed delete only leaves an orphan file behind.
        await storage.destroy(oldAvatar, 'AVATAR').catch((err: unknown) => {
          logger.warn({ err, userId }, 'Could not delete the old avatar');
        });
      }
      return toAuthUser(user, storage);
    },

    /**
     * Revokes every session (all refresh tokens) and starts a fresh one for the caller, so this
     * device stays signed in and every other device has to log in again. Clears mustChangePassword.
     */
    async changePassword(
      userId: string,
      body: ChangePasswordBody,
      meta: RequestMeta,
    ): Promise<Session> {
      const user = await findUser(userId);
      if (!user.passwordHash || !(await bcrypt.compare(body.currentPassword, user.passwordHash))) {
        throw wrongPassword('body.currentPassword');
      }
      const passwordHash = await bcrypt.hash(body.newPassword, env.BCRYPT_COST);
      const updated = await prisma.$transaction(async (tx) => {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'USER_PASSWORD_CHANGED',
            entity: 'User',
            entityId: userId,
            before: { mustChangePassword: user.mustChangePassword },
            after: { mustChangePassword: false },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return tx.user.update({
          where: { id: userId },
          data: { passwordHash, mustChangePassword: false, failedLoginCount: 0, lockedUntil: null },
        });
      });
      return auth.startSession(updated, meta);
    },

    /**
     * Turn the login 2FA (an emailed code on every login) on or off. Needs the current password,
     * so a stolen access token alone cannot switch it off, and a verified email to send codes to.
     */
    async updateTwoFactor(
      userId: string,
      body: UpdateTwoFactorBody,
      meta: RequestMeta,
    ): Promise<AuthUser> {
      const user = await findUser(userId);
      if (!user.passwordHash || !(await bcrypt.compare(body.password, user.passwordHash))) {
        throw wrongPassword('body.password');
      }
      if (body.enabled && (!user.email || !user.emailVerifiedAt)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'আগে ইমেইল যাচাই করুন');
      }
      if (user.twoFactorEnabled === body.enabled) return toAuthUser(user, storage);

      const updated = await prisma.$transaction(async (tx) => {
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: body.enabled ? 'USER_TWO_FACTOR_ENABLED' : 'USER_TWO_FACTOR_DISABLED',
            entity: 'User',
            entityId: userId,
            before: { twoFactorEnabled: user.twoFactorEnabled },
            after: { twoFactorEnabled: body.enabled },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return tx.user.update({
          where: { id: userId },
          data: { twoFactorEnabled: body.enabled },
        });
      });
      return toAuthUser(updated, storage);
    },

    /**
     * Forgotten password, without email (decision 0002): the admin verified the caller on the phone.
     * Returns a temporary password shown once; it is never stored in plain text or logged.
     */
    async adminResetPassword(
      adminId: string,
      userId: string,
      meta: RequestMeta,
    ): Promise<{ temporaryPassword: string }> {
      if (adminId === userId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'নিজের পাসওয়ার্ড প্রোফাইল থেকে বদলান');
      }
      const user = await findUser(userId);
      const temporaryPassword = generateTemporaryPassword();
      const passwordHash = await bcrypt.hash(temporaryPassword, env.BCRYPT_COST);

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: { passwordHash, mustChangePassword: true, failedLoginCount: 0, lockedUntil: null },
        });
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'USER_PASSWORD_RESET',
            entity: 'User',
            entityId: userId,
            before: { mustChangePassword: user.mustChangePassword, lockedUntil: user.lockedUntil },
            after: { mustChangePassword: true, lockedUntil: null },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      return { temporaryPassword };
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;
