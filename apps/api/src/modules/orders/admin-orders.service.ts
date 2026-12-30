import { Prisma, type PrismaClient } from '../../db/index.ts';
import {
  ORDER_ACTION_NOTIFICATIONS,
  ORDER_STOCK_TAKEN_STATUSES,
  SHOP_ERROR_MESSAGES,
  calculateOrderTotals,
  canReviewOrderPayment,
  editableOrderFields,
  formatTaka,
  idSchema,
  nextOrderStatus,
  orderAuditAction,
  orderPaymentReady,
  paymentStatusAfterAction,
  type AdminListOrdersQuery,
  type AdminOrder,
  type AdminOrderDetail,
  type AdminUpdateOrderData,
  type OrderAction,
  type ReviewOrderPaymentBody,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import type { Storage } from '../../lib/storage.ts';
import { AppError } from '../../shared/app-error.ts';
import type { RequestMeta } from '../../shared/request-meta.ts';
import type { CreatedNotification, Notifier } from '../notifications/notifier.ts';

import { orderInclude, toOrder, toOrderStatusLog } from './order-view.ts';

export interface AdminOrdersServiceDeps {
  prisma: PrismaClient;
  storage: Storage;
  notifier: Notifier;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

const adminOrderInclude = {
  ...orderInclude,
  items: {
    ...orderInclude.items,
    include: {
      ...orderInclude.items.include,
      store: { select: { id: true, nameBn: true, isOwn: true } },
    },
  },
  buyer: { select: { id: true, name: true, phone: true, role: true } },
  paymentVerifiedBy: { select: { id: true, name: true } },
} as const satisfies Prisma.OrderInclude;

type AdminOrderRow = Prisma.OrderGetPayload<{ include: typeof adminOrderInclude }>;

const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

const orderNotFound = () =>
  new AppError(404, 'ORDER_NOT_FOUND', SHOP_ERROR_MESSAGES.ORDER_NOT_FOUND);

/** Optional text for an action: the cancel reason or a note for the status log. */
export interface OrderActionInput {
  note?: string;
  reason?: string;
}

export function createAdminOrdersService({
  prisma,
  storage,
  notifier,
  now = () => new Date(),
}: AdminOrdersServiceDeps) {
  function toAdminOrder(row: AdminOrderRow): AdminOrder {
    // toOrder keeps the lines in the same order as the rows.
    const order = toOrder(row, 'ADMIN', storage);
    return {
      ...order,
      items: order.items.map((item, index) => ({ ...item, store: row.items[index]!.store })),
      buyer: row.buyer,
      proofUrl: row.proofKey ? storage.tryPrivateUrl(row.proofKey, 'PAYMENT_PROOF') : null,
      paymentVerifiedBy: row.paymentVerifiedBy,
      paymentVerifiedAt: row.paymentVerifiedAt?.toISOString() ?? null,
    };
  }

  async function detail(id: string): Promise<AdminOrderDetail> {
    const row = await prisma.order.findUnique({
      where: { id },
      include: {
        ...adminOrderInclude,
        statusLogs: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          include: { changedBy: { select: { id: true, name: true } } },
        },
      },
    });
    if (!row) throw orderNotFound();
    return {
      ...toAdminOrder(row),
      history: row.statusLogs.map((log) => ({
        ...toOrderStatusLog(log),
        changedBy: log.changedBy,
      })),
    };
  }

  /** Lock the order and, for stock changes, its product rows (always in id order). */
  async function lockOrder(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
    return tx.order.findUnique({ where: { id }, include: { items: true } });
  }

  return {
    /** GET /admin/orders: newest first; q = order number or the start of a TrxID. */
    async list(
      query: AdminListOrdersQuery,
    ): Promise<{ data: AdminOrder[]; meta: { nextCursor: string | null } }> {
      const cursor = decodeCursor(query.cursor, cursorSchema);
      const at = cursor ? new Date(cursor.t) : null;
      const q = query.q?.toUpperCase();
      const and: Prisma.OrderWhereInput[] = [
        ...(query.status ? [{ status: query.status }] : []),
        ...(query.paymentStatus ? [{ paymentStatus: query.paymentStatus }] : []),
        ...(query.deliveryMethod ? [{ deliveryMethod: query.deliveryMethod }] : []),
        ...(query.buyerId ? [{ buyerId: query.buyerId }] : []),
        ...(q ? [{ OR: [{ orderNo: q }, { trxId: { startsWith: q } }] }] : []),
        ...(query.from ? [{ createdAt: { gte: new Date(query.from) } }] : []),
        ...(query.to ? [{ createdAt: { lt: new Date(query.to) } }] : []),
        ...(cursor && at
          ? [{ OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }]
          : []),
      ];
      const rows = await prisma.order.findMany({
        where: { AND: and },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
        include: adminOrderInclude,
      });
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return { data: page.items.map(toAdminOrder), meta: { nextCursor: page.nextCursor } };
    },

    /** GET /admin/orders/:id: with the status history and who changed it. */
    get: detail,

    /**
     * POST /admin/orders/:id/<action>. CONFIRM needs a checked payment (or cash) and takes the
     * stock; CANCEL after CONFIRM gives it back. Status log, audit log and notification included.
     */
    async act(
      adminId: string,
      id: string,
      action: OrderAction,
      input: OrderActionInput,
      meta: RequestMeta,
    ): Promise<AdminOrderDetail> {
      let created: CreatedNotification[] = [];
      await prisma.$transaction(async (tx) => {
        const order = await lockOrder(tx, id);
        if (!order) throw orderNotFound();
        const to = nextOrderStatus(order, action, 'ADMIN');
        if (!to) {
          throw new AppError(
            409,
            'ORDER_STATUS_CONFLICT',
            SHOP_ERROR_MESSAGES.ORDER_STATUS_CONFLICT,
          );
        }
        if (action === 'CONFIRM' && !orderPaymentReady(order)) {
          throw new AppError(
            409,
            'ORDER_PAYMENT_NOT_VERIFIED',
            SHOP_ERROR_MESSAGES.ORDER_PAYMENT_NOT_VERIFIED,
          );
        }

        const items = [...order.items].sort((a, b) => a.productId.localeCompare(b.productId));
        const productIds = items.map((item) => item.productId);
        if (action === 'CONFIRM') {
          const stock = await tx.$queryRaw<{ id: string; stock: number | bigint }[]>`
            SELECT id, stock FROM products WHERE id IN (${Prisma.join(productIds)})
            ORDER BY id FOR UPDATE`;
          const stockById = new Map(stock.map((row) => [row.id, Number(row.stock)]));
          if (items.some((item) => (stockById.get(item.productId) ?? 0) < item.quantity)) {
            throw new AppError(409, 'OUT_OF_STOCK', SHOP_ERROR_MESSAGES.OUT_OF_STOCK);
          }
          for (const item of items) {
            await tx.product.update({
              where: { id: item.productId },
              data: { stock: { decrement: item.quantity } },
            });
          }
        }
        if (action === 'CANCEL' && ORDER_STOCK_TAKEN_STATUSES.includes(order.status)) {
          await tx.$queryRaw`
            SELECT id FROM products WHERE id IN (${Prisma.join(productIds)}) ORDER BY id FOR UPDATE`;
          for (const item of items) {
            await tx.product.update({
              where: { id: item.productId },
              data: { stock: { increment: item.quantity } },
            });
          }
        }

        const at = now();
        const paymentStatus = paymentStatusAfterAction(action, order) ?? order.paymentStatus;
        const note = action === 'CANCEL' ? (input.reason ?? null) : (input.note ?? null);
        await tx.order.update({
          where: { id },
          data: {
            status: to,
            paymentStatus,
            ...(action === 'CONFIRM' ? { confirmedAt: at } : {}),
            ...(action === 'DELIVER' ? { deliveredAt: at } : {}),
            ...(action === 'CANCEL' ? { cancelledAt: at, cancelledReason: input.reason } : {}),
          },
        });
        await tx.orderStatusLog.create({
          data: { orderId: id, fromStatus: order.status, toStatus: to, changedById: adminId, note },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: orderAuditAction(action),
            entity: 'Order',
            entityId: id,
            before: { status: order.status, paymentStatus: order.paymentStatus },
            after: { status: to, paymentStatus, ...(note ? { note } : {}) },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        created = await notifier.record(tx, {
          type: ORDER_ACTION_NOTIFICATIONS[action],
          params: { orderNo: order.orderNo, ...(input.reason ? { reason: input.reason } : {}) },
          data: { orderId: id },
          to: { buyerId: order.buyerId },
          actorId: adminId,
        });
      });
      void notifier.dispatch(created);
      return detail(id);
    },

    /**
     * PATCH /admin/orders/:id: correct the phone, place, note or quantities, as far as
     * `editableOrderFields` allows. Prices stay as ordered; the total is counted again.
     */
    async update(
      adminId: string,
      id: string,
      body: AdminUpdateOrderData,
      meta: RequestMeta,
    ): Promise<AdminOrderDetail> {
      const invalid = (path: string, message: string) =>
        new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [{ path, message }]);
      if (body.areaId !== undefined) {
        const area = await prisma.area.findFirst({ where: { id: body.areaId, isActive: true } });
        if (!area) throw invalid('body.areaId', 'এলাকা পাওয়া যায়নি');
      }
      await prisma.$transaction(async (tx) => {
        const order = await lockOrder(tx, id);
        if (!order) throw orderNotFound();
        const may = editableOrderFields(order);
        if (
          ((body.phone !== undefined || body.note !== undefined) && !may.contact) ||
          ((body.address !== undefined || body.areaId !== undefined) && !may.address) ||
          (body.items !== undefined && !may.items)
        ) {
          throw new AppError(
            409,
            'ORDER_STATUS_CONFLICT',
            SHOP_ERROR_MESSAGES.ORDER_STATUS_CONFLICT,
          );
        }

        const old = {
          phone: order.phone,
          note: order.note,
          address: order.address,
          areaId: order.areaId,
          subtotal: order.subtotal,
          total: order.total,
        };
        const quantities = (items: { productId: string; quantity: number }[]) =>
          Object.fromEntries(items.map((item) => [item.productId, item.quantity]));
        const before = quantities(order.items);
        const wanted = body.items ? quantities(body.items) : before;
        if (Object.keys(wanted).some((productId) => before[productId] === undefined)) {
          throw invalid('body.items', 'শুধু অর্ডারে থাকা পণ্যের পরিমাণ বদলানো যায়');
        }
        const kept = order.items.filter((item) => wanted[item.productId] !== undefined);
        const itemsChanged = order.items.some((item) => wanted[item.productId] !== item.quantity);
        const totals = calculateOrderTotals(
          kept.map((item) => ({
            unitPrice: item.unitPrice,
            quantity: wanted[item.productId] ?? item.quantity,
          })),
          order.deliveryMethod,
          order.deliveryFee,
        );
        const data = {
          phone: body.phone ?? old.phone,
          note: body.note === undefined ? old.note : body.note,
          address: body.address ?? old.address,
          areaId: body.areaId ?? old.areaId,
          ...(itemsChanged
            ? { subtotal: totals.subtotal, total: totals.total }
            : { subtotal: old.subtotal, total: old.total }),
        };
        const changed = [
          ...(data.phone !== old.phone ? ['ফোন'] : []),
          ...(data.address !== old.address ? ['ঠিকানা'] : []),
          ...(data.areaId !== old.areaId ? ['এলাকা'] : []),
          ...(data.note !== old.note ? ['নোট'] : []),
          ...(itemsChanged
            ? [`পণ্যের পরিমাণ (মোট ${formatTaka(old.total)} থেকে ${formatTaka(data.total)})`]
            : []),
        ];
        if (changed.length === 0) return;

        await tx.order.update({ where: { id }, data });
        if (itemsChanged) {
          await tx.orderItem.deleteMany({
            where: { orderId: id, id: { notIn: kept.map((item) => item.id) } },
          });
          for (const [i, item] of kept.entries()) {
            await tx.orderItem.update({
              where: { id: item.id },
              data: {
                quantity: wanted[item.productId] ?? item.quantity,
                lineTotal: totals.lineTotals[i] ?? item.lineTotal,
              },
            });
          }
        }
        await tx.orderStatusLog.create({
          data: {
            orderId: id,
            fromStatus: order.status,
            toStatus: order.status,
            changedById: adminId,
            note: `অফিস থেকে বদলানো হয়েছে: ${changed.join(', ')}`,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: 'ORDER_UPDATED',
            entity: 'Order',
            entityId: id,
            before: { ...old, items: before },
            after: { ...data, items: wanted },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
      });
      return detail(id);
    },

    /** POST /admin/orders/:id/payment: check a wallet payment once while the order is PLACED. */
    async reviewPayment(
      adminId: string,
      id: string,
      body: ReviewOrderPaymentBody,
      meta: RequestMeta,
    ): Promise<AdminOrderDetail> {
      let created: CreatedNotification[] = [];
      await prisma.$transaction(async (tx) => {
        const order = await lockOrder(tx, id);
        if (!order) throw orderNotFound();
        if (!canReviewOrderPayment(order)) {
          throw new AppError(
            409,
            'ORDER_PAYMENT_ALREADY_REVIEWED',
            SHOP_ERROR_MESSAGES.ORDER_PAYMENT_ALREADY_REVIEWED,
          );
        }
        const verified = body.decision === 'VERIFIED';
        const paymentStatus = verified ? 'PAID' : 'FAILED';
        await tx.order.update({
          where: { id },
          data: verified
            ? { paymentStatus, paymentVerifiedById: adminId, paymentVerifiedAt: now() }
            : { paymentStatus },
        });
        await tx.auditLog.create({
          data: {
            actorId: adminId,
            action: verified ? 'ORDER_PAYMENT_VERIFIED' : 'ORDER_PAYMENT_REJECTED',
            entity: 'Order',
            entityId: id,
            before: { paymentStatus: order.paymentStatus, trxId: order.trxId },
            after: { paymentStatus, ...(body.note ? { note: body.note } : {}) },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
        if (!verified) {
          created = await notifier.record(tx, {
            type: 'ORDER_PAYMENT_REJECTED',
            params: { orderNo: order.orderNo, ...(body.note ? { reason: body.note } : {}) },
            data: { orderId: id },
            to: { buyerId: order.buyerId },
            actorId: adminId,
          });
        }
      });
      void notifier.dispatch(created);
      return detail(id);
    },
  };
}

export type AdminOrdersService = ReturnType<typeof createAdminOrdersService>;
