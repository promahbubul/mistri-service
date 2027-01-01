import { z } from 'zod';

import type { Prisma, PrismaClient } from '../../db/index.ts';
import {
  CONTACT_MESSAGE_ERROR_MESSAGES,
  idSchema,
  type AdminListContactMessagesQuery,
  type ContactMessage,
  type ContactMessageReceipt,
  type ContactMessageStatus,
  type CreateContactMessageData,
} from '../../contracts/index.ts';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';

export interface ContactMessagesServiceDeps {
  prisma: PrismaClient;
}

const include = { handledBy: { select: { id: true, name: true } } } as const;
type ContactMessageRow = Prisma.ContactMessageGetPayload<{ include: typeof include }>;

const NEWEST_FIRST: Prisma.ContactMessageOrderByWithRelationInput[] = [
  { createdAt: 'desc' },
  { id: 'desc' },
];
const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

function afterCursor(cursor: string | undefined): Prisma.ContactMessageWhereInput[] {
  const decoded = decodeCursor(cursor, cursorSchema);
  if (!decoded) return [];
  const at = new Date(decoded.t);
  return [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: decoded.id } }] }];
}

const cursorOf = (row: ContactMessageRow) => ({ t: row.createdAt.toISOString(), id: row.id });

const notFound = () =>
  new AppError(
    404,
    'CONTACT_MESSAGE_NOT_FOUND',
    CONTACT_MESSAGE_ERROR_MESSAGES.CONTACT_MESSAGE_NOT_FOUND,
  );

function toContactMessage(row: ContactMessageRow): ContactMessage {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    area: row.area,
    topic: row.topic,
    message: row.message,
    status: row.status,
    handledBy: row.handledBy,
    handledAt: row.handledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createContactMessagesService({ prisma }: ContactMessagesServiceDeps) {
  return {
    /** POST /contact-messages (no login). */
    async create(body: CreateContactMessageData): Promise<ContactMessageReceipt> {
      const row = await prisma.contactMessage.create({
        data: body,
        select: { id: true, createdAt: true },
      });
      return { id: row.id, createdAt: row.createdAt.toISOString() };
    },

    /** GET /admin/contact-messages: newest first. */
    async list(query: AdminListContactMessagesQuery) {
      const and: Prisma.ContactMessageWhereInput[] = [...afterCursor(query.cursor)];
      if (query.status) and.push({ status: query.status });
      if (query.topic) and.push({ topic: query.topic });
      const rows = await prisma.contactMessage.findMany({
        where: { AND: and },
        orderBy: NEWEST_FIRST,
        include,
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, cursorOf);
      return { data: page.items.map(toContactMessage), meta: { nextCursor: page.nextCursor } };
    },

    /** PATCH /admin/contact-messages/:id: DONE records who and when; other statuses clear it. */
    async updateStatus(
      actorId: string,
      id: string,
      status: ContactMessageStatus,
      meta: RequestMeta,
    ): Promise<ContactMessage> {
      const row = await prisma.$transaction(async (tx) => {
        const current = await tx.contactMessage.findUnique({
          where: { id },
          select: { status: true },
        });
        if (!current) throw notFound();
        if (current.status === status) {
          return tx.contactMessage.findUniqueOrThrow({ where: { id }, include });
        }
        const done = status === 'DONE';
        const updated = await tx.contactMessage.update({
          where: { id },
          data: { status, handledById: done ? actorId : null, handledAt: done ? new Date() : null },
          include,
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'CONTACT_MESSAGE_UPDATED',
            entity: 'ContactMessage',
            entityId: id,
            before: { status: current.status },
            after: { status },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        return updated;
      });
      return toContactMessage(row);
    },
  };
}

export type ContactMessagesService = ReturnType<typeof createContactMessagesService>;
