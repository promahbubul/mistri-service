/**
 * Fake admin money routes for the MSW handlers: GET /admin/settlements, POST
 * /admin/settlements/:id/review, GET /admin/commissions, POST /admin/commissions/:id/waive
 * GET/PATCH /admin/settings/commission and PUT /admin/settings/payment-accounts.
 * They work on the same store as the worker's routes (commissions.ts), so a decision made here is what the worker sees next.
 */
import {
  COMMISSION_ERROR_MESSAGES,
  adminCommissionSchema,
  adminCommissionsResponseSchema,
  adminListCommissionsQuerySchema,
  canWaiveCommission,
  commissionSettingsSchema,
  dataResponse,
  paginatedResponse,
  paginationQuerySchema,
  paymentAccountsSchema,
  reviewSettlementBodySchema,
  adminSettlementSchema,
  settlementSchema,
  settlementStatusSchema,
  updateCommissionSettingsBodySchema,
  waiveCommissionBodySchema,
  type AdminCommission,
  type AdminSettlement,
  type CommissionStatus,
  type Settlement,
} from '@/contracts';

import { fail, ok, page, uploadUrl, validationError, type MockResult } from './bookings';
import {
  dueSummary,
  settlementStatusOf,
  type MoneyStore,
  type StoredCommission,
  type StoredSettlement,
} from './commissions';

/** Same as the api's: not in src/contracts yet. */
const listSettlementsQuerySchema = paginationQuerySchema.extend({
  status: settlementStatusSchema.optional(),
});

const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt);

function viewSettlement(store: MoneyStore, settlement: StoredSettlement): Settlement {
  return settlementSchema.parse({
    ...settlement,
    // Like the api: a commission paid again after a rejection belongs to the newer payment.
    commissionIds: store.commissions
      .filter((c) => c.settlementId === settlement.id)
      .map((c) => c.id),
    proofUrl: settlement.proofKey ? uploadUrl(settlement.proofKey) : null,
  });
}

type Workers = readonly AdminCommission['worker'][];

function viewAdminSettlement(
  store: MoneyStore,
  settlement: StoredSettlement,
  workers: Workers,
): AdminSettlement {
  return adminSettlementSchema.parse({
    ...viewSettlement(store, settlement),
    worker: workers.find((worker) => worker.id === settlement.workerId),
  });
}

function oneSettlement(store: MoneyStore, id: string, workers: Workers): MockResult {
  const settlement = store.settlements.find((s) => s.id === id);
  if (!settlement) return fail(404, 'NOT_FOUND', 'পরিশোধের তথ্য পাওয়া যায়নি');
  const data = viewAdminSettlement(store, settlement, workers);
  return ok(dataResponse(adminSettlementSchema), { data });
}

function listSettlements(store: MoneyStore, query: unknown, workers: Workers): MockResult {
  const parsed = listSettlementsQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const rows = store.settlements
    .filter((s) => !parsed.data.status || s.status === parsed.data.status)
    .sort(newestFirst)
    .map((s) => viewAdminSettlement(store, s, workers));
  return ok(paginatedResponse(adminSettlementSchema), page(rows, parsed.data));
}

function reviewSettlement(
  store: MoneyStore,
  id: string,
  body: unknown,
  workers: Workers,
): MockResult {
  const parsed = reviewSettlementBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const settlement = store.settlements.find((s) => s.id === id);
  if (!settlement) return fail(404, 'NOT_FOUND', 'পরিশোধের তথ্য পাওয়া যায়নি');
  if (settlement.status !== 'PENDING') {
    return fail(409, 'SETTLEMENT_ALREADY_REVIEWED', 'এই পরিশোধ আগেই যাচাই হয়েছে');
  }
  settlement.status = parsed.data.decision;
  settlement.note = parsed.data.note ?? null;
  settlement.verifiedAt = new Date().toISOString();
  if (settlement.status === 'VERIFIED') {
    for (const c of store.commissions) {
      if (c.settlementId === id && c.status === 'DUE') c.status = 'PAID';
    }
  }
  return oneSettlement(store, id, workers);
}

function viewCommission(store: MoneyStore, c: StoredCommission, workers: Workers): AdminCommission {
  return adminCommissionSchema.parse({
    ...c,
    settlementStatus: settlementStatusOf(store, c),
    worker: workers.find((worker) => worker.id === c.workerId),
  });
}

function waiveCommission(
  store: MoneyStore,
  id: string,
  body: unknown,
  workers: Workers,
): MockResult {
  const parsed = waiveCommissionBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const commission = store.commissions.find((c) => c.id === id);
  if (!commission) return fail(404, 'NOT_FOUND', 'কমিশন পাওয়া যায়নি');
  const settlementStatus = settlementStatusOf(store, commission);
  if (!canWaiveCommission({ status: commission.status, settlementStatus })) {
    return fail(409, 'COMMISSION_NOT_DUE', COMMISSION_ERROR_MESSAGES.COMMISSION_NOT_DUE);
  }
  commission.status = 'WAIVED';
  return ok(dataResponse(adminCommissionSchema), {
    data: viewCommission(store, commission, workers),
  });
}

function listCommissions(store: MoneyStore, query: unknown, workers: Workers): MockResult {
  const parsed = adminListCommissionsQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const { status, workerId, overdueOnly, from, to } = parsed.data;
  const rows = store.commissions
    .filter(
      (c) =>
        (!status || c.status === status) &&
        (!workerId || c.workerId === workerId) &&
        (!overdueOnly || (c.status === 'DUE' && dueSummary(store, c.workerId).overdue)) &&
        (!from || Date.parse(c.createdAt) >= Date.parse(from)) &&
        (!to || Date.parse(c.createdAt) < Date.parse(to)),
    )
    .sort(newestFirst);
  const total = (of: CommissionStatus) =>
    rows.filter((c) => c.status === of).reduce((sum, c) => sum + c.amount, 0);
  const { data, meta } = page(rows, parsed.data);
  return ok(adminCommissionsResponseSchema, {
    data: data.map((c) => viewCommission(store, c, workers)),
    meta: {
      ...meta,
      dueTotal: total('DUE'),
      paidTotal: total('PAID'),
      waivedTotal: total('WAIVED'),
    },
  });
}

function commissionSettings(store: MoneyStore, method: string, body: unknown): MockResult {
  if (method === 'PATCH') {
    const parsed = updateCommissionSettingsBodySchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error.issues);
    store.settings = { ...store.settings, ...parsed.data };
  }
  return ok(dataResponse(commissionSettingsSchema), { data: store.settings });
}

function replacePaymentAccounts(store: MoneyStore, body: unknown): MockResult {
  const parsed = paymentAccountsSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  store.paymentAccounts = parsed.data;
  return ok(dataResponse(paymentAccountsSchema), { data: store.paymentAccounts });
}

/** null when the path is not an admin money route. The caller checks that the user is an admin. */
export function adminMoneyRoute(
  method: string,
  path: string,
  body: unknown,
  query: Record<string, unknown>,
  workers: Workers,
  store: MoneyStore,
): MockResult | null {
  if (method === 'GET' && path === '/admin/settlements') {
    return listSettlements(store, query, workers);
  }
  const one = /^\/admin\/settlements\/([^/]+)$/.exec(path)?.[1];
  if (method === 'GET' && one) return oneSettlement(store, one, workers);
  if (method === 'GET' && path === '/admin/commissions') {
    return listCommissions(store, query, workers);
  }
  if ((method === 'GET' || method === 'PATCH') && path === '/admin/settings/commission') {
    return commissionSettings(store, method, body);
  }
  if (method === 'PUT' && path === '/admin/settings/payment-accounts') {
    return replacePaymentAccounts(store, body);
  }
  const reviewed = /^\/admin\/settlements\/([^/]+)\/review$/.exec(path)?.[1];
  if (method === 'POST' && reviewed) return reviewSettlement(store, reviewed, body, workers);
  const waived = /^\/admin\/commissions\/([^/]+)\/waive$/.exec(path)?.[1];
  if (method === 'POST' && waived) return waiveCommission(store, waived, body, workers);
  return null;
}
