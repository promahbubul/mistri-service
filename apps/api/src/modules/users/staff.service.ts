import { Prisma, type PrismaClient, type User } from '../../db/index.ts';
import {
  STAFF_ROLES,
  isStaff,
  type CreateStaffBody,
  type CreateStaffResponse,
  type StaffMember,
  type UpdateStaffBody,
} from '../../contracts/index.ts';
import bcrypt from 'bcryptjs';

import type { Env } from '../../config/env.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';

import { generateTemporaryPassword } from './users.service.ts';

export interface StaffServiceDeps {
  prisma: PrismaClient;
  env: Pick<Env, 'BCRYPT_COST'>;
}

const staffNotFound = () => new AppError(404, 'NOT_FOUND', 'স্টাফ পাওয়া যায়নি');
const phoneTaken = () =>
  new AppError(409, 'PHONE_ALREADY_REGISTERED', 'এই নম্বরে মিস্ত্রী বা স্টাফের অ্যাকাউন্ট আছে');

function toStaffMember(user: User): StaffMember {
  if (!isStaff(user.role)) throw staffNotFound();
  return {
    id: user.id,
    phone: user.phone,
    name: user.name,
    role: user.role,
    status: user.status,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

/** The admins and managers (contracts/staff.ts). ADMIN only. */
export function createStaffService({ prisma, env }: StaffServiceDeps) {
  return {
    /** GET /admin/staff: admins first, then by name. The list is short, so no paging. */
    async list(): Promise<StaffMember[]> {
      const rows = await prisma.user.findMany({
        where: { role: { in: [...STAFF_ROLES] } },
        orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      });
      return rows.map(toStaffMember);
    },

    /** POST /admin/staff: a new account, or an existing customer promoted. */
    async create(
      adminId: string,
      body: CreateStaffBody,
      meta: RequestMeta,
    ): Promise<CreateStaffResponse> {
      const existing = await prisma.user.findUnique({ where: { phone: body.phone } });
      if (existing && existing.role !== 'CUSTOMER') throw phoneTaken();
      // A typed password always wins; otherwise a new account gets a generated one.
      const temporaryPassword = body.password ?? (existing ? null : generateTemporaryPassword());
      const passwordHash = temporaryPassword
        ? await bcrypt.hash(temporaryPassword, env.BCRYPT_COST)
        : null;
      try {
        const user = await prisma.$transaction(async (tx) => {
          const saved = existing
            ? await tx.user.update({
                where: { id: existing.id },
                data: {
                  role: body.role,
                  name: existing.name ?? body.name,
                  ...(passwordHash
                    ? {
                        passwordHash,
                        mustChangePassword: true,
                        failedLoginCount: 0,
                        lockedUntil: null,
                      }
                    : {}),
                },
              })
            : await tx.user.create({
                data: {
                  phone: body.phone,
                  name: body.name,
                  role: body.role,
                  passwordHash,
                  mustChangePassword: true,
                },
              });
          if (existing) {
            // New powers start with a new sign-in.
            await tx.refreshToken.updateMany({
              where: { userId: saved.id, revokedAt: null },
              data: { revokedAt: new Date() },
            });
          }
          await tx.auditLog.create({
            data: {
              actorId: adminId,
              action: 'STAFF_CREATED',
              entity: 'User',
              entityId: saved.id,
              before: existing ? { role: existing.role } : Prisma.DbNull,
              after: {
                phone: saved.phone,
                name: saved.name,
                role: saved.role,
                passwordSet: temporaryPassword !== null,
              },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
          });
          return saved;
        });
        return { staff: toStaffMember(user), temporaryPassword };
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw phoneTaken();
        }
        throw err;
      }
    },

    /** PATCH /admin/staff/:id: role, status or name; never yourself or the last active admin. */
    async update(
      adminId: string,
      userId: string,
      body: UpdateStaffBody,
      meta: RequestMeta,
    ): Promise<StaffMember | null> {
      if ((body.role !== undefined || body.status !== undefined) && adminId === userId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'নিজের রোল বা অবস্থা বদলানো যায় না');
      }
      return prisma.$transaction(async (tx) => {
        const user = await tx.user.findUnique({ where: { id: userId } });
        if (!user || !isStaff(user.role)) throw staffNotFound();
        const role = body.role ?? user.role;
        const status = body.status ?? user.status;
        const losesAdmin = user.role === 'ADMIN' && (role !== 'ADMIN' || status !== 'ACTIVE');
        if (losesAdmin) {
          const admins = await tx.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } });
          if (admins <= 1) {
            throw new AppError(409, 'CONFLICT', 'অন্তত একজন সক্রিয় অ্যাডমিন থাকতে হবে');
          }
        }
        const updated = await tx.user.update({
          where: { id: userId },
          data: { role, status, ...(body.name ? { name: body.name } : {}) },
        });
        if (role !== user.role || status !== user.status) {
          await tx.refreshToken.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'STAFF_UPDATED',
            entity: 'User',
            entityId: userId,
            before: { role: user.role, status: user.status, name: user.name },
            after: { role, status, name: updated.name },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        // Back to CUSTOMER: no longer on the staff list.
        return isStaff(updated.role) ? toStaffMember(updated) : null;
      });
    },
  };
}

export type StaffService = ReturnType<typeof createStaffService>;
