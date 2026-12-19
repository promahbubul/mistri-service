import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  isStaff,
  BOOKING_ACTION_NOTIFICATIONS,
  OPEN_COMPLAINT_STATUSES,
  areaWithDescendants,
  calculateCommission,
  canTransition,
  editableBookingFields,
  effectiveCommissionRate,
  formatTaka,
  schedulesClash,
  staffScheduleProblem,
  type AdminUpdateBookingData,
  type Area,
  type AssignCandidate,
  type AssignCandidatesQuery,
  type Booking,
  type BookingAction,
  type BookingStatus,
  type CommissionSettings,
  type CUSTOMER_PAYMENT_METHODS,
} from '../../contracts/index.ts';

import { loadCommissionSettings } from '../../lib/commission-settings.ts';
import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { AuthContext } from '../../shared/auth-context.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { CreatedNotification, Notifier } from '../notifications/notifier.ts';
import { toWorkerCard, workerInclude } from '../workers/workers.mapper.ts';

import type { BookingsService } from './bookings.service.ts';

/** Not exported by src/contracts as a type; derived from its list. */
type CustomerPaymentMethod = (typeof CUSTOMER_PAYMENT_METHODS)[number];

export interface BookingActionsServiceDeps {
  prisma: PrismaClient;
  storage: Pick<Storage, 'tryPublicUrl' | 'verifyUpload'>;
  bookings: Pick<BookingsService, 'get'>;
  notifier: Notifier;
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
  finalAmount: number | null;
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
  // Raw queries may return unsigned integer columns as bigint: convert them to numbers.
  const rows = await tx.$queryRaw<
    (Omit<LockedBooking, 'skillId' | 'areaId' | 'finalAmount'> & {
      skillId: number | bigint;
      areaId: number | bigint;
      finalAmount: number | bigint | null;
    })[]
  >`
    SELECT id, booking_no AS bookingNo, status, customer_id AS customerId, worker_id AS workerId,
           skill_id AS skillId, area_id AS areaId, scheduled_at AS scheduledAt,
           final_amount AS finalAmount
    FROM bookings WHERE id = ${id} FOR UPDATE`;
  const row = rows[0];
  if (!row) return undefined;
  return {
    ...row,
    skillId: Number(row.skillId),
    areaId: Number(row.areaId),
    finalAmount: row.finalAmount === null ? null : Number(row.finalAmount),
  };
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

/** WORKER_SCHEDULE_CLASH (409) when the worker has another job too close to `scheduledAt`. */
async function assertNoClash(
  tx: Prisma.TransactionClient,
  workerId: string,
  bookingId: string,
  scheduledAt: Date,
  path: string,
): Promise<void> {
  const clashes = (await lockBusyBookings(tx, workerId, bookingId)).filter((other) =>
    schedulesClash(other.scheduledAt, scheduledAt),
  );
  if (clashes.length === 0) return;
  throw new AppError(
    409,
    'WORKER_SCHEDULE_CLASH',
    'এই সময়ে মিস্ত্রীর আরেকটা কাজ আছে',
    clashes.map((other) => ({ path, message: other.bookingNo })),
  );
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
  notifier,
  now = () => new Date(),
}: BookingActionsServiceDeps) {
  /**
   * The notification for one transition, in its transaction. The worker is the one assigned by
   * ASSIGN, otherwise the one the booking had (so UNASSIGN and CANCEL reach the worker removed).
   */
  async function notifyTransition(
    tx: Prisma.TransactionClient,
    booking: LockedBooking,
    action: BookingAction,
    data: Prisma.BookingUncheckedUpdateInput,
    note: string | null,
    actorId: string,
  ): Promise<CreatedNotification[]> {
    const workerId = typeof data.workerId === 'string' ? data.workerId : booking.workerId;
    const [worker, skill, commission] = await Promise.all([
      workerId
        ? tx.worker.findUnique({
            where: { id: workerId },
            select: { userId: true, user: { select: { name: true } } },
          })
        : null,
      tx.skill.findUnique({ where: { id: booking.skillId }, select: { nameBn: true } }),
      action === 'CONFIRM'
        ? tx.commission.findUnique({ where: { bookingId: booking.id }, select: { amount: true } })
        : null,
    ]);
    const amount =
      action === 'COMPLETE' && typeof data.finalAmount === 'number'
        ? data.finalAmount
        : commission?.amount;
    return notifier.record(tx, {
      type: BOOKING_ACTION_NOTIFICATIONS[action],
      params: {
        bookingNo: booking.bookingNo,
        ...(skill ? { skillName: skill.nameBn } : {}),
        ...(worker?.user.name ? { workerName: worker.user.name } : {}),
        ...(amount !== undefined ? { amount } : {}),
        ...(note ? { reason: note } : {}),
      },
      data: { bookingId: booking.id },
      to: { customerId: booking.customerId, workerUserId: worker?.userId ?? null },
      actorId,
    });
  }

  /**
   * One status change in one transaction: lock the booking, check the caller may see it and that
   * the state machine allows the action, run the action's own checks and changes, then write
   * booking_status_logs (+ audit_logs for an admin) and the notification rows; push goes after
   * the commit. Returns the booking as the caller sees it.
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

    const created = await prisma.$transaction(async (tx) => {
      const booking = await lockBooking(tx, bookingId);
      const visible =
        booking &&
        (isStaff(auth.role) ||
          (auth.role === 'CUSTOMER' && booking.customerId === auth.userId) ||
          (auth.role === 'WORKER' && myWorker !== null && booking.workerId === myWorker.id));
      if (!booking || !visible) throw bookingNotFound();

      const next = canTransition(booking.status, action, auth.role);
      if (!next) throw statusConflict(booking.status);
      if (options.requireApprovedWorker) {
        // The admin takes the step for the booking's worker, who must be approved all the same.
        const worker =
          isStaff(auth.role) && booking.workerId
            ? await tx.worker.findUnique({
                where: { id: booking.workerId },
                select: { status: true },
              })
            : myWorker;
        if (worker?.status !== 'APPROVED') {
          throw new AppError(
            403,
            'WORKER_NOT_APPROVED',
            isStaff(auth.role)
              ? 'এই মিস্ত্রীর অ্যাকাউন্ট এখন চালু নেই'
              : 'আপনার মিস্ত্রী অ্যাকাউন্ট এখন চালু নেই',
          );
        }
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
      if (isStaff(auth.role)) {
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
      return notifyTransition(tx, booking, action, data, options.note ?? null, auth.userId);
    });
    void notifier.dispatch(created);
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

  /**
   * The money side of CONFIRM and RESOLVE, in the same transaction (decision 0004): the customer
   * paid the worker directly (`payments`, PAID), the worker owes the platform its commission
   * (`commissions`, DUE, at the skill's rate or the default), the worker gets one more job, and
   * the amounts go to audit_logs.
   */
  async function settle(
    tx: Prisma.TransactionClient,
    booking: LockedBooking,
    paymentMethod: CustomerPaymentMethod,
    settings: CommissionSettings,
    auth: AuthContext,
    meta: RequestMeta,
    at: Date,
  ): Promise<Prisma.BookingUncheckedUpdateInput> {
    if (booking.finalAmount === null || booking.workerId === null) {
      // COMPLETE always sets both; a row without them was edited by hand.
      throw statusConflict(booking.status);
    }
    const skill = await tx.skill.findUniqueOrThrow({
      where: { id: booking.skillId },
      select: { commissionRateBps: true },
    });
    const rateBps = effectiveCommissionRate(skill.commissionRateBps, settings.defaultRateBps);
    const amount = calculateCommission(booking.finalAmount, rateBps);

    await tx.payment.create({
      data: {
        bookingId: booking.id,
        amount: booking.finalAmount,
        method: paymentMethod,
        status: 'PAID',
        paidAt: at,
        recordedById: auth.userId,
      },
    });
    const commission = await tx.commission.create({
      data: {
        bookingId: booking.id,
        workerId: booking.workerId,
        rateBps,
        baseAmount: booking.finalAmount,
        amount,
      },
    });
    await tx.worker.update({
      where: { id: booking.workerId },
      data: { totalJobs: { increment: 1 } },
    });
    await tx.auditLog.create({
      data: {
        actorId: auth.userId,
        action: 'COMMISSION_CREATED',
        entity: 'Commission',
        entityId: commission.id,
        before: Prisma.DbNull,
        after: {
          bookingId: booking.id,
          workerId: booking.workerId,
          paymentMethod,
          baseAmount: booking.finalAmount,
          rateBps,
          amount,
        },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
    });
    return { confirmedAt: at };
  }

  /**
   * DISPUTE files a complaint for the customer against the worker, so the admin sees every
   * problem on one page (decision E1). A complaint the customer already has open on this booking
   * is kept instead (one open complaint per user per booking).
   */
  async function openDisputeComplaint(
    tx: Prisma.TransactionClient,
    booking: LockedBooking,
    reason: string,
  ): Promise<void> {
    const open = await tx.complaint.findFirst({
      where: {
        bookingId: booking.id,
        raisedById: booking.customerId,
        status: { in: [...OPEN_COMPLAINT_STATUSES] },
      },
      select: { id: true },
    });
    if (open) return;
    const worker = booking.workerId
      ? await tx.worker.findUnique({ where: { id: booking.workerId }, select: { userId: true } })
      : null;
    await tx.complaint.create({
      data: {
        bookingId: booking.id,
        raisedById: booking.customerId,
        againstUserId: worker?.userId ?? null,
        description: reason,
      },
    });
  }

  /** RESOLVE, or CANCEL of a DISPUTED booking, closes the dispute complaint with the note. */
  async function closeDisputeComplaint(
    tx: Prisma.TransactionClient,
    booking: LockedBooking,
    resolution: string,
    adminId: string,
    at: Date,
  ): Promise<void> {
    await tx.complaint.updateMany({
      where: {
        bookingId: booking.id,
        raisedById: booking.customerId,
        status: { in: [...OPEN_COMPLAINT_STATUSES] },
      },
      data: { status: 'RESOLVED', resolution, resolvedById: adminId, resolvedAt: at },
    });
  }

  return {
    /** POST /bookings/:id/cancel (customer before work starts; admin also later). */
    cancel(auth: AuthContext, bookingId: string, reason: string, meta: RequestMeta) {
      return act(auth, bookingId, 'CANCEL', meta, {
        note: reason,
        apply: async (tx, booking, at) => {
          if (booking.status === 'DISPUTED') {
            await closeDisputeComplaint(tx, booking, reason, auth.userId, at);
          }
          return {
            cancelledReason: reason,
            cancelledById: auth.userId,
            cancelledAt: at,
          };
        },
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
          await assertNoClash(tx, workerId, booking.id, booking.scheduledAt, 'body.workerId');
          return { workerId, assignedAt: at, acceptedAt: null };
        },
      });
    },

    /**
     * PATCH /admin/bookings/:id: correct the place, the work, the time or the bill, as far as
     * `editableBookingFields` allows. The timeline gets a row with the same status and a note of
     * what changed; the old and new values go to audit_logs.
     */
    async update(
      auth: AuthContext,
      bookingId: string,
      body: AdminUpdateBookingData,
      meta: RequestMeta,
    ): Promise<Booking> {
      const invalid = (path: string, message: string) =>
        new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [{ path, message }]);
      if (body.areaId !== undefined) {
        const area = await prisma.area.findFirst({
          where: { id: body.areaId, isActive: true },
          select: { id: true },
        });
        if (!area) throw invalid('body.areaId', 'এই এলাকা পাওয়া যায়নি');
      }
      await prisma.$transaction(async (tx) => {
        const booking = await lockBooking(tx, bookingId);
        if (!booking) throw bookingNotFound();
        const may = editableBookingFields(booking.status);
        const { areaId, address, description, finalAmount } = body;
        const details = [areaId, address, description].some((value) => value !== undefined);
        if (
          (details && !may.details) ||
          (body.scheduledAt !== undefined && !may.scheduledAt) ||
          (finalAmount !== undefined && !may.finalAmount)
        ) {
          throw statusConflict(booking.status);
        }

        const old = await tx.booking.findUniqueOrThrow({
          where: { id: booking.id },
          select: {
            areaId: true,
            address: true,
            description: true,
            scheduledAt: true,
            finalAmount: true,
          },
        });
        const at = now();
        const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : undefined;
        const moved =
          scheduledAt !== undefined && scheduledAt.getTime() !== old.scheduledAt.getTime();
        if (scheduledAt && moved) {
          const problem = staffScheduleProblem(scheduledAt, at);
          if (problem) throw invalid('body.scheduledAt', problem);
          if (booking.workerId) {
            await tx.$queryRaw`SELECT id FROM workers WHERE id = ${booking.workerId} FOR UPDATE`;
            await assertNoClash(tx, booking.workerId, booking.id, scheduledAt, 'body.scheduledAt');
          }
        }

        const changed = [
          ...(moved ? ['সময়'] : []),
          ...(areaId !== undefined && areaId !== old.areaId ? ['এলাকা'] : []),
          ...(address !== undefined && address !== old.address ? ['ঠিকানা'] : []),
          ...(description !== undefined && description !== old.description ? ['কাজের বিবরণ'] : []),
          ...(finalAmount !== undefined && finalAmount !== old.finalAmount
            ? [`বিল (${formatTaka(old.finalAmount ?? 0)} থেকে ${formatTaka(finalAmount)})`]
            : []),
        ];
        if (changed.length === 0) return;

        const data = {
          areaId: areaId ?? old.areaId,
          address: address ?? old.address,
          description: description ?? old.description,
          scheduledAt: scheduledAt ?? old.scheduledAt,
          finalAmount: finalAmount ?? old.finalAmount,
        };
        await tx.booking.update({
          where: { id: booking.id },
          // The map pin belongs to the old address.
          data: { ...data, ...(data.address === old.address ? {} : { lat: null, lng: null }) },
        });
        await tx.bookingStatusLog.create({
          data: {
            bookingId: booking.id,
            fromStatus: booking.status,
            toStatus: booking.status,
            changedById: auth.userId,
            note: `অফিস থেকে বদলানো হয়েছে: ${changed.join(', ')}`,
            createdAt: at,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: auth.userId,
            action: 'BOOKING_UPDATED',
            entity: 'Booking',
            entityId: booking.id,
            before: { ...old, scheduledAt: old.scheduledAt.toISOString() },
            after: { ...data, scheduledAt: data.scheduledAt.toISOString() },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      return bookings.get(auth, bookingId);
    },

    /** POST /bookings/:id/accept (assigned worker, or the admin for them under /admin). */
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

    /** POST /bookings/:id/confirm (customer, or the admin for a customer without the app). */
    async confirm(
      auth: AuthContext,
      bookingId: string,
      paymentMethod: CustomerPaymentMethod,
      meta: RequestMeta,
    ) {
      const settings = await loadCommissionSettings(prisma);
      return act(auth, bookingId, 'CONFIRM', meta, {
        apply: (tx, booking, at) => settle(tx, booking, paymentMethod, settings, auth, meta, at),
      });
    },

    /** POST /bookings/:id/dispute (customer, with what went wrong): a complaint for the admin. */
    dispute(auth: AuthContext, bookingId: string, reason: string, meta: RequestMeta) {
      return act(auth, bookingId, 'DISPUTE', meta, {
        note: reason,
        apply: async (tx, booking) => {
          await openDisputeComplaint(tx, booking, reason);
          return {};
        },
      });
    },

    /** POST /admin/bookings/:id/resolve: the dispute is settled for the worker, like CONFIRM. */
    async resolve(
      auth: AuthContext,
      bookingId: string,
      body: { note: string; paymentMethod: CustomerPaymentMethod },
      meta: RequestMeta,
    ) {
      const settings = await loadCommissionSettings(prisma);
      return act(auth, bookingId, 'RESOLVE', meta, {
        note: body.note,
        apply: async (tx, booking, at) => {
          await closeDisputeComplaint(tx, booking, body.note, auth.userId, at);
          return settle(tx, booking, body.paymentMethod, settings, auth, meta, at);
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
