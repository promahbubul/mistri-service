import type { Prisma, PrismaClient } from '../../db/index.ts';
import {
  idSchema,
  redactAuditValue,
  type AdminListAuditLogsQuery,
  type AuditLog,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';

export interface AuditServiceDeps {
  prisma: PrismaClient;
}

const auditInclude = {
  actor: { select: { id: true, name: true, role: true } },
} satisfies Prisma.AuditLogInclude;
type AuditRow = Prisma.AuditLogGetPayload<{ include: typeof auditInclude }>;

const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

/** before / after are redacted on the way out, so no hash, NID or token reaches the screen. */
function toAuditLog(row: AuditRow): AuditLog {
  return {
    id: row.id,
    actor: row.actor,
    action: row.action,
    entity: row.entity,
    entityId: row.entityId,
    before: row.before === null ? null : redactAuditValue(row.before),
    after: row.after === null ? null : redactAuditValue(row.after),
    ip: row.ip,
    userAgent: row.userAgent,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Read only (decision E8): there is no route to edit or delete an audit log. */
export function createAuditService({ prisma }: AuditServiceDeps) {
  return {
    /** GET /admin/audit-logs: newest first, every filter optional. */
    async list(
      query: AdminListAuditLogsQuery,
    ): Promise<{ data: AuditLog[]; meta: { nextCursor: string | null } }> {
      const and: Prisma.AuditLogWhereInput[] = [];
      if (query.action) and.push({ action: query.action });
      if (query.entity) and.push({ entity: query.entity });
      if (query.entityId) and.push({ entityId: query.entityId });
      if (query.actorId) and.push({ actorId: query.actorId });
      if (query.from) and.push({ createdAt: { gte: new Date(query.from) } });
      if (query.to) and.push({ createdAt: { lt: new Date(query.to) } });
      const decoded = decodeCursor(query.cursor, cursorSchema);
      if (decoded) {
        const at = new Date(decoded.t);
        and.push({ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: decoded.id } }] });
      }
      const rows = await prisma.auditLog.findMany({
        where: { AND: and },
        include: auditInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
      });
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return { data: page.items.map(toAuditLog), meta: { nextCursor: page.nextCursor } };
    },
  };
}

export type AuditService = ReturnType<typeof createAuditService>;
