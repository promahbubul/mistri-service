import type { Prisma } from '../db/index.ts';
import type { PaymentMethod } from '../contracts/index.ts';

import { AppError } from '../shared/app-error.ts';

/**
 * 409 TRX_ID_ALREADY_USED when this method + TrxID was already sent for a commission settlement
 * or a shop order (decision 0004: one transfer pays for one thing). A rejected settlement or a
 * failed order payment does not count: that TrxID never matched a real transfer for it.
 * Locks the rows it finds, so call it inside the transaction that saves the TrxID.
 */
export async function assertTrxIdUnused(
  tx: Prisma.TransactionClient,
  method: PaymentMethod,
  trxId: string,
): Promise<void> {
  const [settlement] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM commission_settlements
    WHERE method = ${method} AND trx_id = ${trxId} AND status <> 'REJECTED'
    LIMIT 1 FOR UPDATE`;
  const [order] = settlement
    ? [settlement]
    : await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM orders
        WHERE payment_method = ${method} AND trx_id = ${trxId} AND payment_status <> 'FAILED'
        LIMIT 1 FOR UPDATE`;
  if (order) {
    throw new AppError(409, 'TRX_ID_ALREADY_USED', 'এই TrxID দিয়ে আগেই টাকা জমা হয়েছে', [
      { path: 'body.trxId', message: 'এই TrxID আগেই ব্যবহার হয়েছে' },
    ]);
  }
}
