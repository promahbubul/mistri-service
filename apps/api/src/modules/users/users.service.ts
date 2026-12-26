import { randomInt } from 'node:crypto';

import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  idSchema,
  isStaff,
  type AdminCreateCustomerBody,
  type AdminCreateCustomerResponse,
  type AdminCustomer,
  type AdminListCustomersQuery,
  type AdminResetPasswordBody,
  type AdminUpdateCustomerBody,
  type Role,
  type AuthUser,
  type ChangePasswordBody,
  type DeleteMeBody,
  type UpdateMeBody,
} from '../../contracts/index.ts';
import bcrypt from 'bcryptjs';
import type { Logger } from 'pino';
import { z } from 'zod';

import type { Env } from '../../config/env.ts';
import { decodeCursor, paginate } from '../../lib/cursor.ts';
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

export function generateTemporaryPassword(): string {
  let password = '';
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) {
    password += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
  }
  return password;
}

/** Keyset of the customer list: newest first, id breaks ties. */
const customerCursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

/** Bookings and orders that are still running; an account cannot be deleted in the middle of one. */
const OPEN_BOOKING_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED',
  'DISPUTED',
] as const;
const OPEN_ORDER_STATUSES = [
  'PLACED',
  'CONFIRMED',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
] as const;

/**
 * Stands in for the phone of a deleted account: phone is unique and required, and the number is
 * freed so the person can register again. 20 chars, the column size; never a valid E.164 number.
 */
export const deletedPhone = (userId: string) => `deleted-${userId.replace(/-/g, '').slice(-12)}`;

const accountDeleted = () =>
  new AppError(409, 'CONFLICT', 'এই অ্যাকাউন্টটা মুছে ফেলা হয়েছে, বদলানো যাবে না');

const userNotFound = () => new AppError(404, 'NOT_FOUND', 'ইউজার পাওয়া যায়নি');

export function createUsersService({ prisma, env, auth, storage, logger }: UsersServiceDeps) {
  async function findUser(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw userNotFound();
    return user;
  }

  type CustomerRow = Prisma.UserGetPayload<{
    include: { _count: { select: { bookingsAsCustomer: true; orders: true } } };
  }>;
  const toAdminCustomer = (row: CustomerRow): AdminCustomer => ({
    id: row.id,
    phone: row.phone,
    name: row.name,
    status: row.status,
    avatarUrl: storage.tryPublicUrl(row.avatarKey),
    createdAt: row.createdAt.toISOString(),
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
    bookingCount: row._count.bookingsAsCustomer,
    orderCount: row._count.orders,
  });

  return {
    /** Customers for the admin, newest first; `q` matches name or phone. */
    async listCustomers(
      query: AdminListCustomersQuery,
    ): Promise<{ items: AdminCustomer[]; nextCursor: string | null }> {
      const cursor = decodeCursor(query.cursor, customerCursorSchema);
      const at = cursor ? new Date(cursor.t) : undefined;
      const filters: Prisma.UserWhereInput[] = [
        { role: 'CUSTOMER' },
        ...(query.status ? [{ status: query.status }] : []),
        ...(query.q
          ? [{ OR: [{ name: { contains: query.q } }, { phone: { contains: query.q } }] }]
          : []),
        ...(cursor && at
          ? [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }]
          : []),
      ];
      const rows = await prisma.user.findMany({
        where: { AND: filters },
        include: { _count: { select: { bookingsAsCustomer: true, orders: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return {
        items: page.items.map(toAdminCustomer),
        nextCursor: page.nextCursor,
      };
    },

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
        // 400, not 401: a 401 would make the apps drop the session and refresh.
        throw new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
          { path: 'body.currentPassword', message: 'বর্তমান পাসওয়ার্ড ভুল' },
        ]);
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
     * Forgotten password (decision 0002): the admin verified the caller on the phone.
     * Returns a temporary password shown once; it is never stored in plain text or logged.
     */
    async adminResetPassword(
      actor: { userId: string; role: Role },
      userId: string,
      body: AdminResetPasswordBody,
      meta: RequestMeta,
    ): Promise<{ temporaryPassword: string }> {
      const adminId = actor.userId;
      if (adminId === userId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'নিজের পাসওয়ার্ড প্রোফাইল থেকে বদলান');
      }
      const user = await findUser(userId);
      if (user.status === 'DELETED') throw accountDeleted();
      // A manager must not take over a staff account.
      if (actor.role !== 'ADMIN' && isStaff(user.role)) {
        throw new AppError(403, 'FORBIDDEN', 'স্টাফের পাসওয়ার্ড শুধু অ্যাডমিন রিসেট করতে পারেন');
      }
      const temporaryPassword = body.newPassword ?? generateTemporaryPassword();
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
            after: {
              mustChangePassword: true,
              lockedUntil: null,
              typed: Boolean(body.newPassword),
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      return { temporaryPassword };
    },

    /** GET /admin/users/:id: one customer. */
    async adminGetCustomer(userId: string): Promise<AdminCustomer> {
      const row = await prisma.user.findFirst({
        where: { id: userId, role: 'CUSTOMER' },
        include: { _count: { select: { bookingsAsCustomer: true, orders: true } } },
      });
      if (!row) throw userNotFound();
      return toAdminCustomer(row);
    },

    /**
     * DELETE /me: the person deletes their own account (Play Store rule). Asks the password again.
     * Not while a booking, an order or a commission due is open (409 ACCOUNT_HAS_OPEN_WORK), and
     * never for staff. Name, phone, photo and password are wiped, sessions and push tokens end, a
     * worker leaves the search; bookings, reviews and money records stay (audit ACCOUNT_DELETED).
     */
    async deleteMe(userId: string, body: DeleteMeBody, meta: RequestMeta): Promise<void> {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { worker: true },
      });
      if (!user || user.status === 'DELETED') throw userNotFound();
      if (!user.passwordHash || !(await bcrypt.compare(body.password, user.passwordHash))) {
        // 400, not 401: a 401 would make the apps drop the session and refresh.
        throw new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
          { path: 'body.password', message: 'পাসওয়ার্ড ভুল' },
        ]);
      }
      if (isStaff(user.role)) {
        throw new AppError(403, 'FORBIDDEN', 'স্টাফ অ্যাকাউন্ট অ্যাডমিন বন্ধ করবেন');
      }
      const workerId = user.worker?.id;
      const [openBookings, openOrders, dues] = await Promise.all([
        prisma.booking.count({
          where: {
            status: { in: [...OPEN_BOOKING_STATUSES] },
            OR: [{ customerId: userId }, ...(workerId ? [{ workerId }] : [])],
          },
        }),
        prisma.order.count({
          where: { buyerId: userId, status: { in: [...OPEN_ORDER_STATUSES] } },
        }),
        workerId ? prisma.commission.count({ where: { workerId, status: 'DUE' } }) : 0,
      ]);
      if (openBookings + openOrders + dues > 0) {
        throw new AppError(
          409,
          'ACCOUNT_HAS_OPEN_WORK',
          dues > 0
            ? 'কমিশন বকেয়া আছে। আগে বকেয়া পরিশোধ করুন, তারপর অ্যাকাউন্ট মুছতে পারবেন।'
            : 'চলমান বুকিং বা অর্ডার আছে। সেগুলো শেষ বা বাতিল হলে অ্যাকাউন্ট মুছতে পারবেন।',
        );
      }

      await prisma.$transaction(async (tx) => {
        const now = new Date();
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.pushToken.deleteMany({ where: { userId } });
        await tx.otpCode.deleteMany({ where: { phone: user.phone } });
        if (workerId) {
          await tx.worker.update({
            where: { id: workerId },
            data: { availability: 'OFFLINE', status: 'BLOCKED' },
          });
        }
        await tx.user.update({
          where: { id: userId },
          data: {
            status: 'DELETED',
            name: null,
            phone: deletedPhone(userId),
            avatarKey: null,
            passwordHash: null,
            mustChangePassword: false,
            signupDeviceId: null,
            signupIp: null,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: 'ACCOUNT_DELETED',
            entity: 'User',
            entityId: userId,
            before: { role: user.role, status: user.status },
            after: { status: 'DELETED' },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      if (user.avatarKey) {
        // The photo is personal data too; a failed delete is only logged.
        await storage.destroy(user.avatarKey, 'AVATAR').catch((err: unknown) => {
          logger.warn({ err, userId }, 'avatar delete failed after account deletion');
        });
      }
    },

    /**
     * PATCH /admin/users/:id: name, photo, block and, for an ADMIN, the phone number (audit
     * USER_UPDATED). A block or a new phone number ends every session.
     */
    async adminUpdateCustomer(
      staff: { userId: string; role: Role },
      userId: string,
      body: AdminUpdateCustomerBody,
      meta: RequestMeta,
    ): Promise<AdminCustomer> {
      const user = await findUser(userId);
      if (user.role !== 'CUSTOMER') throw userNotFound();
      if (user.status === 'DELETED') throw accountDeleted();
      if (body.phone !== undefined && staff.role !== 'ADMIN') {
        throw new AppError(403, 'FORBIDDEN', 'ফোন নম্বর শুধু অ্যাডমিন বদলাতে পারেন');
      }
      const newAvatar = body.avatarKey !== undefined && body.avatarKey !== user.avatarKey;
      if (newAvatar && body.avatarKey) {
        await storage.verifyUpload(body.avatarKey, 'AVATAR', staff.userId, 'body.avatarKey');
      }
      const data = {
        name: body.name ?? user.name,
        phone: body.phone ?? user.phone,
        status: body.status ?? user.status,
      };
      let row: CustomerRow;
      try {
        row = await prisma.$transaction(async (tx) => {
          const updated = await tx.user.update({
            where: { id: userId },
            data: { ...data, ...(body.avatarKey ? { avatarKey: body.avatarKey } : {}) },
            include: { _count: { select: { bookingsAsCustomer: true, orders: true } } },
          });
          if (data.phone !== user.phone || data.status !== user.status) {
            await tx.refreshToken.updateMany({
              where: { userId, revokedAt: null },
              data: { revokedAt: new Date() },
            });
          }
          await tx.auditLog.create({
            data: {
              actorId: staff.userId,
              action: 'USER_UPDATED',
              entity: 'User',
              entityId: userId,
              before: { name: user.name, phone: user.phone, status: user.status },
              after: { ...data, ...(newAvatar ? { fields: ['avatarKey'] } : {}) },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          return updated;
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে', [
            { path: 'body.phone', message: 'এই নম্বরে আগেই অ্যাকাউন্ট আছে' },
          ]);
        }
        throw err;
      }
      if (newAvatar && user.avatarKey) {
        await storage.destroy(user.avatarKey, 'AVATAR').catch((err: unknown) => {
          logger.warn({ err, userId }, 'Could not delete the old avatar');
        });
      }
      return toAdminCustomer(row);
    },

    /**
     * POST /admin/users: a customer account opened by an admin, with no OTP or sign-up limit.
     * The temporary password is returned once and must be changed at the first login.
     */
    async adminCreateCustomer(
      adminId: string,
      body: AdminCreateCustomerBody,
      meta: RequestMeta,
    ): Promise<AdminCreateCustomerResponse> {
      const temporaryPassword = generateTemporaryPassword();
      const passwordHash = await bcrypt.hash(temporaryPassword, env.BCRYPT_COST);
      try {
        const user = await prisma.$transaction(async (tx) => {
          const created = await tx.user.create({
            data: {
              phone: body.phone,
              name: body.name,
              passwordHash,
              role: 'CUSTOMER',
              mustChangePassword: true,
            },
          });
          await tx.auditLog.create({
            data: {
              actorId: adminId,
              action: 'USER_CREATED',
              entity: 'User',
              entityId: created.id,
              after: { phone: created.phone, name: created.name, role: created.role },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          return created;
        });
        return {
          customer: {
            id: user.id,
            phone: user.phone,
            name: user.name,
            status: user.status,
            avatarUrl: null,
            createdAt: user.createdAt.toISOString(),
            lastLoginAt: null,
            bookingCount: 0,
            orderCount: 0,
          },
          temporaryPassword,
        };
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppError(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে আগেই অ্যাকাউন্ট আছে');
        }
        throw err;
      }
    },
  };
}

export type UsersService = ReturnType<typeof createUsersService>;
