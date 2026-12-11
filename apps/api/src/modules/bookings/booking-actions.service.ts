import { Prisma, type PrismaClient } from '@mistri/db';
import {
  areaWithDescendants,
  canTransition,
  schedulesClash,
  type Area,
  type AssignCandidate,
  type AssignCandidatesQuery,
  type Booking,
  type BookingAction,
  type BookingStatus,
} from '@mistri/shared';

import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { AuthContext } from '../../shared/auth-context.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import { toWorkerCard, workerInclude } from '../workers/workers.mapper.ts';

import type { BookingsService } from './bookings.service.ts';

export interface BookingActionsServiceDeps {
  prisma: PrismaClient;
  storage: Pick<Storage, 'tryPublicUrl' | 'verifyUpload'>;
  bookings: Pick<BookingsService, 'get'>;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

/** Bookings that hold a worker's time slot. */
const BUSY_STATUSES: readonly BookingStatus[] = ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'];

/** The booking row read with its lock: the latest committed version, never a stale snapshot. */
interface LockedBooking {
  id: string;
  bookingNo: string;
  status: BookingStatus;
  customerId: string;
  workerId: string | null;
  skillId: number;
  areaId: number;
  scheduledAt: Date;
}

const bookingNotFound = () => new AppError(404, 'BOOKING_NOT_FOUND', 'বুকিং পাওয়া যায়নি');
const statusConflict = (status: BookingStatus) =>
  new AppError(409, 'BOOKING_STATUS_CONFLICT', 'বুকিংয়ের এখনকার অবস্থায় এটা করা যায় না', [
    { path: 'status', message: status },
  ]);

async function lockBooking(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<LockedBooking | undefined> {
  const rows = await tx.$queryRaw<LockedBooking[]>`
    SELECT id, booking_no AS bookingNo, status, customer_id AS customerId, worker_id AS workerId,
           skill_id AS skillId, area_id AS areaId, scheduled_at AS scheduledAt
    FROM bookings WHERE id = ${id} FOR UPDATE`;
  return rows[0];
}

/** The worker's busy bookings, locked, so a parallel assign of the same worker waits for us. */
async function lockBusyBookings(
  tx: Prisma.TransactionClient,
  workerId: string,
  exceptBookingId: string,
): Promise<{ bookingNo: string; scheduledAt: Date }[]> {
  return tx.$queryRaw<{ bookingNo: string; scheduledAt: Date }[]>`
    SELECT booking_no AS bookingNo, scheduled_at AS scheduledAt
    FROM bookings
    WHERE worker_id = ${workerId} AND id <> ${exceptBookingId}
      AND status IN (${Prisma.join([...BUSY_STATUSES])})
    FOR UPDATE`;
}

/** Areas that cover `areaId`: itself, the areas inside it and the areas it lies in. */
function coveringAreas(areas: readonly Area[], areaId: number): Set<number> {
  const ids = new Set(areaWithDescendants(areas, areaId));
  const parentOf = new Map(areas.map((area) => [area.id, area.parentId]));
  for (let id = parentOf.get(areaId); id != null && !ids.has(id); id = parentOf.get(id)) {
    ids.add(id);
  }
  return ids;
}

export function createBookingActionsService({
  prisma,
  storage,
  bookings,
  now = () => new Date(),
}: BookingActionsServiceDeps) {
  /**
   * One status change in one transaction: lock the booking, check the caller may see it and that
   * the state machine allows the action, run the action's own checks and changes, then write
   * booking_status_logs (+ audit_logs for an admin). Returns the booking as the caller sees it.
   */
  async function transition(
    auth: AuthContext,
    bookingId: string,
    action: BookingAction,
    meta: RequestMeta,
    options: {
      note?: string | null;
      /** ACCEPT and START: a suspended or blocked worker cannot take on work. */
      requireApprovedWorker?: boolean;
      apply?: (
        tx: Prisma.TransactionClient,
        booking: LockedBooking,
        at: Date,
      ) => Promise<Prisma.BookingUncheckedUpdateInput>;
    } = {},
  ): Promise<void> {
    const myWorker =
      auth.role === 'WORKER'
        ? await prisma.worker.findUnique({
            where: { userId: auth.userId },
            select: { id: true, status: true },
          })
        : null;

    await prisma.$transaction(async (tx) => {
      const booking = await lockBooking(tx, bookingId);
      const visible =
        booking &&
        (auth.role === 'ADMIN' ||
          (auth.role === 'CUSTOMER' && booking.customerId === auth.userId) ||
          (auth.role === 'WORKER' && myWorker !== null && booking.workerId === myWorker.id));
      if (!booking || !visible) throw bookingNotFound();

      const next = canTransition(booking.status, action, auth.role);
      if (!next) throw statusConflict(booking.status);
      if (options.requireApprovedWorker && myWorker?.status !== 'APPROVED') {
        throw new AppError(403, 'WORKER_NOT_APPROVED', 'আপনার মিস্ত্রী অ্যাকাউন্ট এখন চালু নেই');
      }

      const at = now();
      const data = (await options.apply?.(tx, booking, at)) ?? {};
      await tx.booking.update({ where: { id: booking.id }, data: { ...data, status: next } });
      await tx.bookingStatusLog.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: next,
          changedById: auth.userId,
          note: options.note ?? null,
          createdAt: at,
        },
      });
      if (auth.role === 'ADMIN') {
        await tx.auditLog.create({
          data: {
            actorId: auth.userId,
            action: `BOOKING_${action}`,
            entity: 'Booking',
            entityId: booking.id,
            before: { status: booking.status, workerId: booking.workerId },
            after: {
              status: next,
              workerId: data.workerId === undefined ? booking.workerId : data.workerId,
              ...(options.note ? { note: options.note } : {}),
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      }
    });
  }

  /** transition, then the booking as the caller now sees it. */
  async function act(
    auth: AuthContext,
    bookingId: string,
    action: BookingAction,
    meta: RequestMeta,
    options: Parameters<typeof transition>[4] = {},
  ): Promise<Booking> {
    await transition(auth, bookingId, action, meta, options);
    return bookings.get(auth, bookingId);
  }

  /** Photos are checked on Cloudinary before the transaction (network calls). */
  async function verifyPhotos(
    auth: AuthContext,
    keys: string[],
    purpose: 'BOOKING_BEFORE' | 'BOOKING_AFTER',
  ) {
    for (const [i, key] of keys.entries()) {
      await storage.verifyUpload(key, purpose, auth.userId, `body.mediaKeys.${i}`);
    }
  }

  function addPhotos(
    tx: Prisma.TransactionClient,
    bookingId: string,
    keys: string[],
    kind: 'BEFORE' | 'AFTER',
    auth: AuthContext,
    at: Date,
  ) {
    return tx.bookingMedia.createMany({
      data: keys.map((mediaKey) => ({
        bookingId,
        mediaKey,
        kind,
        uploadedById: auth.userId,
        createdAt: at,
      })),
    });
  }

  return {
    /** POST /bookings/:id/cancel (customer before work starts; admin also later). */
    cancel(auth: AuthContext, bookingId: string, reason: string, meta: RequestMeta) {
      return act(auth, bookingId, 'CANCEL', meta, {
        note: reason,
        apply: async (_tx, _booking, at) => ({
          cancelledReason: reason,
          cancelledById: auth.userId,
          cancelledAt: at,
        }),
      });
    },

    /**
     * POST /admin/bookings/:id/assign: the worker must be APPROVED, active, have the skill and be
     * free (WORKER_SCHEDULE_CLASH). The worker's busy bookings are locked, so two admins assigning
     * the same worker at once cannot both succeed.
     */
    assign(
      auth: AuthContext,
      bookingId: string,
      workerId: string,
      note: string | undefined,
      meta: RequestMeta,
    ) {
      return act(auth, bookingId, 'ASSIGN', meta, {
        note: note ?? null,
        apply: async (tx, booking, at) => {
          const locked = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM workers WHERE id = ${workerId} FOR UPDATE`;
          const worker = locked[0]
            ? await tx.worker.findFirst({
                where: {
                  id: workerId,
                  status: 'APPROVED',
                  user: { status: 'ACTIVE' },
                  skills: { some: { skillId: booking.skillId } },
                },
                select: { id: true },
              })
            : null;
          if (!worker) {
            throw new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
              { path: 'body.workerId', message: 'এই মিস্ত্রীকে এই কাজ দেওয়া যাবে না' },
            ]);
          }
          const clashes = (await lockBusyBookings(tx, workerId, booking.id)).filter((other) =>
            schedulesClash(other.scheduledAt, booking.scheduledAt),
          );
          if (clashes.length > 0) {
            throw new AppError(
              409,
              'WORKER_SCHEDULE_CLASH',
              'এই সময়ে মিস্ত্রীর আরেকটা কাজ আছে',
              clashes.map((other) => ({ path: 'body.workerId', message: other.bookingNo })),
            );
          }
          return { workerId, assignedAt: at, acceptedAt: null };
        },
      });
    },

    /** POST /bookings/:id/accept (assigned worker). */
    accept(auth: AuthContext, bookingId: string, meta: RequestMeta) {
      return act(auth, bookingId, 'ACCEPT', meta, {
        requireApprovedWorker: true,
        apply: async (_tx, _booking, at) => ({ acceptedAt: at }),
      });
    },

    /**
     * POST /bookings/:id/reject (assigned worker, with a reason): back to PENDING for the admin.
     * The worker cannot see the booking afterwards, so nothing is returned (204).
     */
    reject(auth: AuthContext, bookingId: string, reason: string, meta: RequestMeta) {
      return transition(auth, bookingId, 'REJECT', meta, {
        note: reason,
        apply: async () => ({ workerId: null, assignedAt: null, acceptedAt: null }),
      });
    },

    /** POST /bookings/:id/start with BOOKING_BEFORE photos of the worker. */
    async start(auth: AuthContext, bookingId: string, mediaKeys: string[], meta: RequestMeta) {
      await verifyPhotos(auth, mediaKeys, 'BOOKING_BEFORE');
      return act(auth, bookingId, 'START', meta, {
        requireApprovedWorker: true,
        apply: async (tx, booking, at) => {
          await addPhotos(tx, booking.id, mediaKeys, 'BEFORE', auth, at);
          return { startedAt: at };
        },
      });
    },

    /** POST /bookings/:id/complete with the final bill and BOOKING_AFTER photos. */
    async complete(
      auth: AuthContext,
      bookingId: string,
      body: { finalAmount: number; mediaKeys: string[]; note?: string | undefined },
      meta: RequestMeta,
    ) {
      await verifyPhotos(auth, body.mediaKeys, 'BOOKING_AFTER');
      return act(auth, bookingId, 'COMPLETE', meta, {
        note: body.note ?? null,
        apply: async (tx, booking, at) => {
          await addPhotos(tx, booking.id, body.mediaKeys, 'AFTER', auth, at);
          return { finalAmount: body.finalAmount, completedAt: at };
        },
      });
    },

    /** POST /admin/bookings/:id/unassign: back to PENDING to assign someone else. */
    unassign(auth: AuthContext, bookingId: string, reason: string, meta: RequestMeta) {
      return act(auth, bookingId, 'UNASSIGN', meta, {
        note: reason,
        apply: async () => ({ workerId: null, assignedAt: null, acceptedAt: null }),
      });
    },

    /**
     * GET /admin/bookings/:id/candidates: approved workers with the skill, requested worker first,
     * then free, online and best rated. A worker covers the booking's area when they listed it,
     * an area inside it or an area it lies in (a union covers its wards).
     */
    async candidates(bookingId: string, query: AssignCandidatesQuery): Promise<AssignCandidate[]> {
      const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw bookingNotFound();

      const areas = await prisma.area.findMany({
        select: { id: true, nameBn: true, nameEn: true, type: true, parentId: true },
      });
      const covering = coveringAreas(areas, booking.areaId);
      const rows = await prisma.worker.findMany({
        where: {
          status: 'APPROVED',
          user: { status: 'ACTIVE' },
          skills: { some: { skillId: booking.skillId } },
          // The worker the customer picked is always listed, even from another area.
          ...(query.includeOtherAreas
            ? {}
            : {
                OR: [
                  { areas: { some: { areaId: { in: [...covering] } } } },
                  ...(booking.requestedWorkerId ? [{ id: booking.requestedWorkerId }] : []),
                ],
              }),
        },
        include: {
          ...workerInclude,
          assignedTo: {
            where: { status: { in: [...BUSY_STATUSES] }, id: { not: booking.id } },
            select: { bookingNo: true, scheduledAt: true },
          },
        },
      });

      const candidates = rows.map((row) => ({
        ...toWorkerCard(row, storage),
        phone: row.user.phone,
        isRequested: row.id === booking.requestedWorkerId,
        inArea: row.areas.some(({ areaId }) => covering.has(areaId)),
        clashingBookingNos: row.assignedTo
          .filter((other) => schedulesClash(other.scheduledAt, booking.scheduledAt))
          .map((other) => other.bookingNo),
      }));
      const rank = (c: AssignCandidate) => [
        c.isRequested ? 0 : 1,
        c.inArea ? 0 : 1,
        c.clashingBookingNos.length === 0 ? 0 : 1,
        c.availability === 'ONLINE' ? 0 : 1,
        -c.avgRating,
      ];
      return candidates.sort((a, b) => {
        const ra = rank(a);
        const rb = rank(b);
        for (let i = 0; i < ra.length; i += 1) {
          const diff = (ra[i] ?? 0) - (rb[i] ?? 0);
          if (diff !== 0) return diff;
        }
        return a.id.localeCompare(b.id);
      });
    },
  };
}

export type BookingActionsService = ReturnType<typeof createBookingActionsService>;
