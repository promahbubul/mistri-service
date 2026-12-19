import type { Prisma, PrismaClient } from '../../db/index.ts';
import {
  COMPLAINT_ERROR_MESSAGES,
  OPEN_COMPLAINT_STATUSES,
  canChangeComplaintStatus,
  canCloseComplaint,
  canRaiseComplaint,
  complaintAgainstRole,
  idSchema,
  type AdminComplaint,
  type AdminListComplaintsQuery,
  type BookingStatus,
  type Complaint,
  type ComplaintStatus,
  type CreateComplaintBody,
  type ListComplaintsQuery,
  type UpdateComplaintBody,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import { AppError } from '../../shared/app-error.ts';
import type { AuthContext } from '../../shared/auth-context.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { CreatedNotification, Notifier } from '../notifications/notifier.ts';

export interface ComplaintsServiceDeps {
  prisma: PrismaClient;
  notifier: Notifier;
}

const notFound = () => new AppError(404, 'NOT_FOUND', 'অভিযোগ পাওয়া যায়নি');
const bookingNotFound = () => new AppError(404, 'BOOKING_NOT_FOUND', 'বুকিং পাওয়া যায়নি');
const statusConflict = (status: ComplaintStatus) =>
  new AppError(
    409,
    'COMPLAINT_STATUS_CONFLICT',
    COMPLAINT_ERROR_MESSAGES.COMPLAINT_STATUS_CONFLICT,
    [{ path: 'status', message: status }],
  );

const party = { select: { id: true, name: true, role: true, phone: true } } as const;
const complaintInclude = {
  booking: { select: { id: true, bookingNo: true } },
  raisedBy: party,
  againstUser: party,
  resolvedBy: { select: { id: true, name: true } },
} satisfies Prisma.ComplaintInclude;
type ComplaintRow = Prisma.ComplaintGetPayload<{ include: typeof complaintInclude }>;

const NEWEST_FIRST: Prisma.ComplaintOrderByWithRelationInput[] = [
  { createdAt: 'desc' },
  { id: 'desc' },
];
const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

function afterCursor(cursor: string | undefined): Prisma.ComplaintWhereInput[] {
  const decoded = decodeCursor(cursor, cursorSchema);
  if (!decoded) return [];
  const at = new Date(decoded.t);
  return [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: decoded.id } }] }];
}

const cursorOf = (row: ComplaintRow) => ({ t: row.createdAt.toISOString(), id: row.id });

/** User view: names only, never phone numbers. */
function toComplaint(row: ComplaintRow): Complaint {
  return {
    id: row.id,
    booking: row.booking,
    raisedBy: { id: row.raisedBy.id, name: row.raisedBy.name, role: row.raisedBy.role },
    against: row.againstUser
      ? { id: row.againstUser.id, name: row.againstUser.name, role: row.againstUser.role }
      : null,
    description: row.description,
    status: row.status,
    resolution: row.resolution,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAdminComplaint(row: ComplaintRow): AdminComplaint {
  return {
    ...toComplaint(row),
    raisedBy: row.raisedBy,
    against: row.againstUser,
    resolvedBy: row.resolvedBy,
  };
}

export function createComplaintsService({ prisma, notifier }: ComplaintsServiceDeps) {
  const findRow = (id: string) =>
    prisma.complaint.findUniqueOrThrow({ where: { id }, include: complaintInclude });

  return {
    /**
     * POST /complaints (customer or worker). With a booking: it must be the caller's (customer) or
     * assigned to them (worker), it is against the other party, and only one OPEN or IN_REVIEW
     * complaint per user per booking (the booking row is locked so two requests cannot race).
     */
    async create(auth: AuthContext, body: CreateComplaintBody): Promise<Complaint> {
      if (!canRaiseComplaint(auth.role)) {
        throw new AppError(403, 'FORBIDDEN', 'অ্যাডমিন অভিযোগ জমা দিতে পারেন না');
      }
      let created: CreatedNotification[] = [];
      const id = await prisma.$transaction(async (tx) => {
        let againstUserId: string | null = null;
        let bookingNo: string | undefined;
        if (body.bookingId !== undefined) {
          const [locked] = await tx.$queryRaw<
            { bookingNo: string; customerId: string; workerId: string | null }[]
          >`SELECT booking_no AS bookingNo, customer_id AS customerId, worker_id AS workerId
            FROM bookings WHERE id = ${body.bookingId} FOR UPDATE`;
          // A worker's user id never changes: a plain read is enough.
          const worker = locked?.workerId
            ? await tx.worker.findUnique({
                where: { id: locked.workerId },
                select: { userId: true },
              })
            : null;
          const booking = locked && { ...locked, workerUserId: worker?.userId ?? null };
          const mine =
            booking &&
            ((auth.role === 'CUSTOMER' && booking.customerId === auth.userId) ||
              (auth.role === 'WORKER' && booking.workerUserId === auth.userId));
          if (!booking || !mine) throw bookingNotFound();

          const open = await tx.complaint.findFirst({
            where: {
              bookingId: body.bookingId,
              raisedById: auth.userId,
              status: { in: [...OPEN_COMPLAINT_STATUSES] },
            },
            select: { id: true },
          });
          if (open) {
            throw new AppError(
              409,
              'COMPLAINT_ALREADY_OPEN',
              COMPLAINT_ERROR_MESSAGES.COMPLAINT_ALREADY_OPEN,
            );
          }
          const against = complaintAgainstRole(auth.role);
          againstUserId = against === 'CUSTOMER' ? booking.customerId : booking.workerUserId;
          bookingNo = booking.bookingNo;
        }

        const complaint = await tx.complaint.create({
          data: {
            bookingId: body.bookingId ?? null,
            raisedById: auth.userId,
            againstUserId,
            description: body.description,
          },
        });
        created = await notifier.record(tx, {
          type: 'COMPLAINT_RECEIVED',
          params: bookingNo ? { bookingNo } : {},
          data: {
            complaintId: complaint.id,
            ...(body.bookingId ? { bookingId: body.bookingId } : {}),
          },
          to: {},
          actorId: auth.userId,
        });
        return complaint.id;
      });
      void notifier.dispatch(created);
      return toComplaint(await findRow(id));
    },

    /** GET /complaints: the ones the caller raised, newest first. */
    async listMine(
      userId: string,
      query: ListComplaintsQuery,
    ): Promise<{ data: Complaint[]; meta: { nextCursor: string | null } }> {
      const rows = await prisma.complaint.findMany({
        where: {
          AND: [
            { raisedById: userId },
            ...(query.status ? [{ status: query.status }] : []),
            ...afterCursor(query.cursor),
          ],
        },
        include: complaintInclude,
        orderBy: NEWEST_FIRST,
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, cursorOf);
      return { data: page.items.map(toComplaint), meta: { nextCursor: page.nextCursor } };
    },

    /** GET /admin/complaints: every complaint, newest first; userId = raised by OR against. */
    async adminList(
      query: AdminListComplaintsQuery,
    ): Promise<{ data: AdminComplaint[]; meta: { nextCursor: string | null } }> {
      const and: Prisma.ComplaintWhereInput[] = [...afterCursor(query.cursor)];
      if (query.status) and.push({ status: query.status });
      if (query.bookingId) and.push({ bookingId: query.bookingId });
      if (query.userId) {
        and.push({ OR: [{ raisedById: query.userId }, { againstUserId: query.userId }] });
      }
      if (query.from) and.push({ createdAt: { gte: new Date(query.from) } });
      if (query.to) and.push({ createdAt: { lt: new Date(query.to) } });
      if (query.q) {
        const person = { OR: [{ name: { contains: query.q } }, { phone: { contains: query.q } }] };
        and.push({
          OR: [
            { booking: { bookingNo: { contains: query.q.toUpperCase() } } },
            { raisedBy: person },
            { againstUser: person },
          ],
        });
      }
      const rows = await prisma.complaint.findMany({
        where: { AND: and },
        include: complaintInclude,
        orderBy: NEWEST_FIRST,
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, cursorOf);
      return { data: page.items.map(toAdminComplaint), meta: { nextCursor: page.nextCursor } };
    },

    /** GET /admin/complaints/:id. */
    async adminGet(id: string): Promise<AdminComplaint> {
      const row = await prisma.complaint.findUnique({ where: { id }, include: complaintInclude });
      if (!row) throw notFound();
      return toAdminComplaint(row);
    },

    /**
     * PATCH /admin/complaints/:id: OPEN → IN_REVIEW → RESOLVED / REJECTED. A complaint about a
     * DISPUTED booking closes only by resolving or cancelling the booking. Audit logged; closing
     * tells the raiser the decision.
     */
    async update(
      adminId: string,
      complaintId: string,
      body: UpdateComplaintBody,
      meta: RequestMeta,
    ): Promise<AdminComplaint> {
      const created = await prisma.$transaction(async (tx) => {
        // Lock the booking before the complaint, the same order as the booking actions
        // (DISPUTE / RESOLVE / CANCEL change both), so the two cannot deadlock.
        const ref = await tx.complaint.findUnique({
          where: { id: complaintId },
          select: { bookingId: true },
        });
        if (!ref) throw notFound();
        const [booking] = ref.bookingId
          ? await tx.$queryRaw<{ status: BookingStatus; bookingNo: string }[]>`
              SELECT status, booking_no AS bookingNo FROM bookings
              WHERE id = ${ref.bookingId} FOR UPDATE`
          : [];
        const [locked] = await tx.$queryRaw<{ status: ComplaintStatus; raisedById: string }[]>`
          SELECT status, raised_by_id AS raisedById FROM complaints
          WHERE id = ${complaintId} FOR UPDATE`;
        if (!locked) throw notFound();
        const row = {
          ...locked,
          bookingId: ref.bookingId,
          bookingStatus: booking?.status ?? null,
          bookingNo: booking?.bookingNo ?? null,
        };
        if (!canChangeComplaintStatus(row.status, body.status)) throw statusConflict(row.status);
        const closing = body.status !== 'IN_REVIEW';
        if (closing && !canCloseComplaint(row.bookingStatus)) throw statusConflict(row.status);

        const at = new Date();
        await tx.complaint.update({
          where: { id: complaintId },
          data: {
            status: body.status,
            ...(closing
              ? { resolution: body.resolution ?? null, resolvedById: adminId, resolvedAt: at }
              : {}),
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'COMPLAINT_STATUS_CHANGED',
            entity: 'Complaint',
            entityId: complaintId,
            before: { status: row.status },
            after: {
              status: body.status,
              ...(closing && body.resolution ? { resolution: body.resolution } : {}),
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        if (!closing) return [];
        return notifier.record(tx, {
          type: 'COMPLAINT_RESOLVED',
          params: {
            ...(body.resolution ? { reason: body.resolution } : {}),
            ...(row.bookingNo ? { bookingNo: row.bookingNo } : {}),
          },
          data: {
            complaintId,
            ...(row.bookingId ? { bookingId: row.bookingId } : {}),
          },
          to: { raiserId: row.raisedById },
          actorId: adminId,
        });
      });
      void notifier.dispatch(created);
      return toAdminComplaint(await findRow(complaintId));
    },
  };
}

export type ComplaintsService = ReturnType<typeof createComplaintsService>;
