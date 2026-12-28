import type { Prisma, PrismaClient } from '../../db/index.ts';
import {
  ORDER_NO_COUNTER,
  SHOP_ERROR_MESSAGES,
  buildOrderNo,
  calculateOrderTotals,
  canResubmitOrderPayment,
  idSchema,
  nextOrderStatus,
  paymentStatusAfterAction,
  type CancelOrderBody,
  type CreateOrderData,
  type ListOrdersQuery,
  type Order,
  type OrderDetail,
  type OrderStatus,
  type ResubmitOrderPaymentData,
} from '../../contracts/index.ts';
import { z } from 'zod';

import { decodeCursor, paginate } from '../../lib/cursor.ts';
import { loadShopSettings } from '../../lib/shop-settings.ts';
import type { Storage } from '../../lib/storage.ts';
import { assertTrxIdUnused } from '../../lib/trx-id.ts';
import { AppError } from '../../shared/app-error.ts';
import type { CreatedNotification, Notifier } from '../notifications/notifier.ts';

import { orderInclude, toOrder, toOrderStatusLog } from './order-view.ts';

export interface OrdersServiceDeps {
  prisma: PrismaClient;
  storage: Storage;
  notifier: Notifier;
  /** The server clock; tests pass a fixed one. */
  now?: () => Date;
}

const cursorSchema = z.object({ t: z.iso.datetime(), id: idSchema });

const orderNotFound = () =>
  new AppError(404, 'ORDER_NOT_FOUND', SHOP_ERROR_MESSAGES.ORDER_NOT_FOUND);
const statusConflict = () =>
  new AppError(409, 'ORDER_STATUS_CONFLICT', SHOP_ERROR_MESSAGES.ORDER_STATUS_CONFLICT);

/** Lock the order row (status changes and payment updates are serialised per order). */
async function lockOrder(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id} FOR UPDATE`;
  return tx.order.findUnique({ where: { id } });
}

export function createOrdersService({
  prisma,
  storage,
  notifier,
  now = () => new Date(),
}: OrdersServiceDeps) {
  /**
   * Reserves the next order number in its own short transaction, like booking numbers: a failed
   * order leaves a gap, which is fine for a reference number.
   */
  async function nextOrderNo(at: Date): Promise<string> {
    const value = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO counters (name, value) VALUES (${ORDER_NO_COUNTER}, 1)
        ON DUPLICATE KEY UPDATE value = value + 1`;
      const counter = await tx.counter.findUniqueOrThrow({ where: { name: ORDER_NO_COUNTER } });
      return counter.value;
    });
    return buildOrderNo(value, at);
  }

  /** The buyer's own order with its history; 404 for anyone else's. */
  async function findMine(buyerId: string, id: string): Promise<OrderDetail> {
    const row = await prisma.order.findFirst({
      where: { id, buyerId },
      include: { ...orderInclude, statusLogs: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
    });
    if (!row) throw orderNotFound();
    return { ...toOrder(row, 'BUYER', storage), history: row.statusLogs.map(toOrderStatusLog) };
  }

  return {
    /** POST /orders: prices from the database; stock is only taken when the admin confirms. */
    async create(buyerId: string, body: CreateOrderData): Promise<OrderDetail> {
      if (body.proofKey) {
        await storage.verifyUpload(body.proofKey, 'PAYMENT_PROOF', buyerId, 'body.proofKey');
      }
      if (body.areaId !== null) {
        const area = await prisma.area.findFirst({ where: { id: body.areaId, isActive: true } });
        if (!area) {
          throw new AppError(400, 'VALIDATION_ERROR', 'দেওয়া তথ্য সঠিক নয়', [
            { path: 'body.areaId', message: 'এলাকা পাওয়া যায়নি' },
          ]);
        }
      }
      const at = now();
      const orderNo = await nextOrderNo(at);

      let created: CreatedNotification[] = [];
      const id = await prisma.$transaction(async (tx) => {
        // One order at a time per buyer, so the TrxID check below cannot race with their own.
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${buyerId} FOR UPDATE`;

        const productIds = body.items.map((item) => item.productId);
        const products = await tx.product.findMany({
          where: { id: { in: productIds }, isActive: true },
          select: { id: true, nameBn: true, price: true, costPrice: true, storeId: true },
        });
        const byId = new Map(products.map((product) => [product.id, product]));
        const lines = body.items.map((item) => {
          const product = byId.get(item.productId);
          if (!product) {
            throw new AppError(409, 'PRODUCT_UNAVAILABLE', SHOP_ERROR_MESSAGES.PRODUCT_UNAVAILABLE);
          }
          return { product, quantity: item.quantity };
        });

        const settings = await loadShopSettings(tx);
        const totals = calculateOrderTotals(
          lines.map((line) => ({ unitPrice: line.product.price, quantity: line.quantity })),
          body.deliveryMethod,
          settings.homeDeliveryFee,
        );
        if (totals.total !== body.expectedTotal) {
          throw new AppError(409, 'ORDER_PRICE_CHANGED', SHOP_ERROR_MESSAGES.ORDER_PRICE_CHANGED);
        }
        if (body.trxId) await assertTrxIdUnused(tx, body.paymentMethod, body.trxId);

        const order = await tx.order.create({
          data: {
            orderNo,
            buyerId,
            deliveryMethod: body.deliveryMethod,
            address: body.address,
            areaId: body.areaId,
            phone: body.phone,
            note: body.note,
            subtotal: totals.subtotal,
            deliveryFee: totals.deliveryFee,
            total: totals.total,
            paymentMethod: body.paymentMethod,
            trxId: body.trxId,
            senderAccount: body.senderAccount,
            proofKey: body.proofKey,
            createdAt: at,
            items: {
              create: lines.map((line, i) => ({
                productId: line.product.id,
                // Store and cost price as they are now, so later edits never change this sale.
                storeId: line.product.storeId,
                nameBn: line.product.nameBn,
                unitPrice: line.product.price,
                unitCost: line.product.costPrice,
                quantity: line.quantity,
                lineTotal: totals.lineTotals[i] ?? 0,
              })),
            },
            statusLogs: { create: { fromStatus: null, toStatus: 'PLACED', changedById: buyerId } },
          },
          select: { id: true },
        });
        created = await notifier.record(tx, {
          type: 'ORDER_PLACED',
          params: { orderNo, amount: totals.total },
          data: { orderId: order.id },
          to: {},
          actorId: buyerId,
        });
        return order.id;
      });
      void notifier.dispatch(created);
      return findMine(buyerId, id);
    },

    /** GET /orders: the caller's orders, newest first. */
    async listMine(
      buyerId: string,
      query: ListOrdersQuery,
    ): Promise<{ data: Order[]; meta: { nextCursor: string | null } }> {
      const cursor = decodeCursor(query.cursor, cursorSchema);
      const at = cursor ? new Date(cursor.t) : null;
      const rows = await prisma.order.findMany({
        where: {
          buyerId,
          ...(query.status ? { status: query.status } : {}),
          ...(cursor && at
            ? { OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: cursor.id } }] }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
        include: orderInclude,
      });
      const page = paginate(rows, query.limit, (row) => ({
        t: row.createdAt.toISOString(),
        id: row.id,
      }));
      return {
        data: page.items.map((row) => toOrder(row, 'BUYER', storage)),
        meta: { nextCursor: page.nextCursor },
      };
    },

    /** GET /orders/:id */
    getMine: findMine,

    /** POST /orders/:id/cancel: the buyer may cancel only while the order is PLACED. */
    async cancel(buyerId: string, id: string, body: CancelOrderBody): Promise<OrderDetail> {
      let created: CreatedNotification[] = [];
      await prisma.$transaction(async (tx) => {
        const order = await lockOrder(tx, id);
        if (!order || order.buyerId !== buyerId) throw orderNotFound();
        const to: OrderStatus | null = nextOrderStatus(order, 'CANCEL', 'BUYER');
        if (!to) throw statusConflict();
        const paymentStatus = paymentStatusAfterAction('CANCEL', order);
        await tx.order.update({
          where: { id },
          data: {
            status: to,
            cancelledAt: now(),
            cancelledReason: body.reason,
            ...(paymentStatus ? { paymentStatus } : {}),
          },
        });
        await tx.orderStatusLog.create({
          data: {
            orderId: id,
            fromStatus: order.status,
            toStatus: to,
            changedById: buyerId,
            note: body.reason,
          },
        });
        created = await notifier.record(tx, {
          type: 'ORDER_CANCELLED',
          params: { orderNo: order.orderNo, reason: body.reason },
          data: { orderId: id },
          to: { buyerId },
          actorId: buyerId,
        });
      });
      void notifier.dispatch(created);
      return findMine(buyerId, id);
    },

    /** POST /orders/:id/payment: a new TrxID after the admin rejected the first one. */
    async resubmitPayment(
      buyerId: string,
      id: string,
      body: ResubmitOrderPaymentData,
    ): Promise<OrderDetail> {
      if (body.proofKey) {
        await storage.verifyUpload(body.proofKey, 'PAYMENT_PROOF', buyerId, 'body.proofKey');
      }
      await prisma.$transaction(async (tx) => {
        const order = await lockOrder(tx, id);
        if (!order || order.buyerId !== buyerId) throw orderNotFound();
        if (!canResubmitOrderPayment(order)) throw statusConflict();
        await assertTrxIdUnused(tx, body.paymentMethod, body.trxId);
        await tx.order.update({
          where: { id },
          data: {
            paymentMethod: body.paymentMethod,
            trxId: body.trxId,
            senderAccount: body.senderAccount,
            proofKey: body.proofKey,
            paymentStatus: 'PENDING',
            paymentVerifiedById: null,
            paymentVerifiedAt: null,
          },
        });
      });
      return findMine(buyerId, id);
    },
  };
}

export type OrdersService = ReturnType<typeof createOrdersService>;
