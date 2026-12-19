import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  isStaff,
  areaWithDescendants,
  bookingStatusesForScope,
  buildBookingNo,
  idSchema,
  scheduleProblem,
  staffScheduleProblem,
  SCHEDULE_PROBLEM_MESSAGES,
  type AdminCreateBookingData,
  type AdminListBookingsQuery,
  type Booking,
  type BookingSummary,
  type CreateBookingData,
  type ListBookingsQuery,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { AuthContext } from '../../shared/auth-context.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { Notifier } from '../notifications/notifier.ts';

import {
  bookingDetailInclude,
  bookingSummaryInclude,
  toBooking,
  toBookingSummary,
} from './bookings.mapper.ts';

export interface BookingsServiceDeps {
  prisma: PrismaClient;
  storage: Pick<Storage, 'verifyUpload' | 'tryPublicUrl' | 'tryPrivateUrl'>;
  notifier: Notifier;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

const BOOKING_NO_COUNTER = 'booking_no';

const bookingNotFound = () => new AppError(404, 'BOOKING_NOT_FOUND', 'বুকিং পাওয়া যায়নি');

function invalid(path: string, message: string) {
  return new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [{ path, message }]);
}

/** Newest first; uuid v7 ids break ties in the same millisecond. */
const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.BookingOrderByWithRelationInput[];

const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

function afterCursor(cursor: string | undefined): Prisma.BookingWhereInput[] {
  const decoded = decodeCursor(cursor, cursorSchema);
  if (!decoded) return [];
  const at = new Date(decoded.t);
  return [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: decoded.id } }] }];
}

const cursorOf = (row: { createdAt: Date; id: string }) => ({
  t: row.createdAt.toISOString(),
  id: row.id,
});

export function createBookingsService({
  prisma,
  storage,
  notifier,
  now = () => new Date(),
}: BookingsServiceDeps) {
  /** Who may see which bookings: a customer their own, a worker those assigned to them, an admin all. */
  async function visibleTo(auth: AuthContext): Promise<Prisma.BookingWhereInput | null> {
    if (isStaff(auth.role)) return {};
    if (auth.role === 'CUSTOMER') return { customerId: auth.userId };
    const worker = await prisma.worker.findUnique({
      where: { userId: auth.userId },
      select: { id: true },
    });
    return worker ? { workerId: worker.id } : null;
  }

  /**
   * Reserves the next booking number in its own short transaction, so the hot `counters` row is
   * locked only for the increment and not for the whole booking write (the Phase I load test
   * showed bursts queueing behind it). A booking write that fails afterwards leaves a gap in the
   * sequence; booking numbers are references, not an unbroken series.
   */
  async function nextBookingNo(at: Date): Promise<string> {
    const value = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO counters (name, value) VALUES (${BOOKING_NO_COUNTER}, 1)
        ON DUPLICATE KEY UPDATE value = value + 1`;
      const counter = await tx.counter.findUniqueOrThrow({ where: { name: BOOKING_NO_COUNTER } });
      return counter.value;
    });
    return buildBookingNo(value, at);
  }

  async function findDetail(where: Prisma.BookingWhereInput) {
    return prisma.booking.findFirst({ where, include: bookingDetailInclude });
  }

  /** A PENDING booking for `customerId`; `staff` is set when the admin takes it by phone. */
  async function insert(
    auth: AuthContext,
    customerId: string,
    body: CreateBookingData,
    clock: Date,
    staff?: RequestMeta,
  ): Promise<Booking> {
    const [skill, area] = await Promise.all([
      prisma.skill.findFirst({ where: { id: body.skillId, isActive: true } }),
      prisma.area.findFirst({ where: { id: body.areaId, isActive: true } }),
    ]);
    if (!skill) throw invalid('body.skillId', 'এই বিভাগ পাওয়া যায়নি');
    if (!area) throw invalid('body.areaId', 'এই এলাকা পাওয়া যায়নি');

    if (body.requestedWorkerId !== undefined) {
      const worker = await prisma.worker.findFirst({
        where: {
          id: body.requestedWorkerId,
          status: 'APPROVED',
          user: { status: 'ACTIVE' },
          skills: { some: { skillId: body.skillId } },
        },
        select: { id: true },
      });
      if (!worker) {
        throw invalid('body.requestedWorkerId', 'এই মিস্ত্রী এই কাজের জন্য পাওয়া যায়নি');
      }
    }
    for (const [i, key] of body.mediaKeys.entries()) {
      await storage.verifyUpload(key, 'BOOKING_REQUEST', auth.userId, `body.mediaKeys.${i}`);
    }

    const bookingNo = await nextBookingNo(clock);
    const { id, created } = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.create({
        data: {
          bookingNo,
          customerId,
          requestedWorkerId: body.requestedWorkerId ?? null,
          skillId: body.skillId,
          areaId: body.areaId,
          address: body.address,
          lat: body.location ? new Prisma.Decimal(body.location.lat.toFixed(6)) : null,
          lng: body.location ? new Prisma.Decimal(body.location.lng.toFixed(6)) : null,
          description: body.description,
          scheduledAt: new Date(body.scheduledAt),
        },
      });
      if (body.mediaKeys.length > 0) {
        await tx.bookingMedia.createMany({
          data: body.mediaKeys.map((mediaKey) => ({
            bookingId: booking.id,
            mediaKey,
            kind: 'REQUEST' as const,
            uploadedById: auth.userId,
          })),
        });
      }
      await tx.bookingStatusLog.create({
        data: {
          bookingId: booking.id,
          fromStatus: null,
          toStatus: 'PENDING',
          changedById: auth.userId,
        },
      });
      if (staff) {
        await tx.auditLog.create({
          data: {
            actorId: auth.userId,
            action: 'BOOKING_CREATED',
            entity: 'Booking',
            entityId: booking.id,
            before: Prisma.DbNull,
            after: { bookingNo, customerId },
            ip: staff.ip,
            userAgent: staff.userAgent,
          },
        });
      }
      const created = await notifier.record(tx, {
        type: 'BOOKING_CREATED',
        params: { bookingNo, skillName: skill.nameBn },
        data: { bookingId: booking.id },
        to: {},
        actorId: auth.userId,
      });
      return { id: booking.id, created };
    });
    void notifier.dispatch(created);

    const row = await findDetail({ id });
    if (!row) throw bookingNotFound();
    return toBooking(row, auth.role, storage);
  }

  return {
    /** POST /bookings: a PENDING booking for the admin to assign. */
    async create(auth: AuthContext, body: CreateBookingData): Promise<Booking> {
      const clock = now();
      const problem = scheduleProblem(body.scheduledAt, clock);
      if (problem) throw invalid('body.scheduledAt', SCHEDULE_PROBLEM_MESSAGES[problem]);
      return insert(auth, auth.userId, body, clock);
    },

    /** POST /admin/bookings: the same booking, taken by phone for an active customer. */
    async adminCreate(
      auth: AuthContext,
      { customerId, ...body }: AdminCreateBookingData,
      meta: RequestMeta,
    ): Promise<Booking> {
      const clock = now();
      const problem = staffScheduleProblem(body.scheduledAt, clock);
      if (problem) throw invalid('body.scheduledAt', problem);
      const customer = await prisma.user.findFirst({
        where: { id: customerId, role: 'CUSTOMER', status: 'ACTIVE' },
        select: { id: true },
      });
      if (!customer) throw invalid('body.customerId', 'এই গ্রাহক পাওয়া যায়নি বা ব্লক আছেন');
      return insert(auth, customerId, { ...body, mediaKeys: [] }, clock, meta);
    },

    /** GET /bookings: the caller's own (customer) or assigned (worker) bookings. */
    async list(
      auth: AuthContext,
      query: ListBookingsQuery,
    ): Promise<{ items: BookingSummary[]; nextCursor: string | null }> {
      const scope = await visibleTo(auth);
      if (!scope) return { items: [], nextCursor: null };
      const filters: Prisma.BookingWhereInput[] = [
        scope,
        ...(query.scope ? [{ status: { in: bookingStatusesForScope(query.scope) } }] : []),
        ...(query.status ? [{ status: query.status }] : []),
        ...afterCursor(query.cursor),
      ];
      const rows = await prisma.booking.findMany({
        where: { AND: filters },
        include: bookingSummaryInclude,
        orderBy: NEWEST_FIRST,
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, cursorOf);
      return {
        items: page.items.map((row) => toBookingSummary(row, auth.role, storage)),
        nextCursor: page.nextCursor,
      };
    },

    /** GET /bookings/:id: 404 for a booking the caller may not see, like a missing one. */
    async get(auth: AuthContext, id: string): Promise<Booking> {
      const scope = await visibleTo(auth);
      if (!scope) throw bookingNotFound();
      const row = await findDetail({ AND: [{ id }, scope] });
      if (!row) throw bookingNotFound();
      return toBooking(row, auth.role, storage);
    },

    /** GET /admin/bookings: every booking, newest first. `q` = booking number or customer phone. */
    async adminList(
      query: AdminListBookingsQuery,
    ): Promise<{ items: BookingSummary[]; nextCursor: string | null }> {
      let areaIds: number[] | undefined;
      if (query.area !== undefined) {
        const areas = await prisma.area.findMany({
          select: { id: true, nameBn: true, nameEn: true, type: true, parentId: true },
        });
        areaIds = areaWithDescendants(areas, query.area);
      }
      const q = query.q?.toUpperCase();
      const filters: Prisma.BookingWhereInput[] = [
        ...(query.status ? [{ status: query.status }] : []),
        ...(query.skill !== undefined ? [{ skillId: query.skill }] : []),
        ...(areaIds ? [{ areaId: { in: areaIds } }] : []),
        ...(query.workerId ? [{ workerId: query.workerId }] : []),
        ...(query.customerId ? [{ customerId: query.customerId }] : []),
        ...(query.from ? [{ scheduledAt: { gte: new Date(query.from) } }] : []),
        ...(query.to ? [{ scheduledAt: { lt: new Date(query.to) } }] : []),
        ...(q
          ? [
              {
                OR: [
                  { bookingNo: { contains: q } },
                  { customer: { phone: { contains: query.q } } },
                ],
              },
            ]
          : []),
        ...afterCursor(query.cursor),
      ];
      const rows = await prisma.booking.findMany({
        where: { AND: filters },
        include: bookingSummaryInclude,
        orderBy: NEWEST_FIRST,
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, cursorOf);
      return {
        items: page.items.map((row) => toBookingSummary(row, 'ADMIN', storage)),
        nextCursor: page.nextCursor,
      };
    },
  };
}

export type BookingsService = ReturnType<typeof createBookingsService>;
