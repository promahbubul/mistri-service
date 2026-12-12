/**
 * Fake commission data and rules for the MSW handlers (same as apps/mobile's mock-commissions.ts): GET /commissions, POST /commissions/settlements
 * and GET /payment-accounts. A confirmed booking adds a DUE commission (recordCommission), like the
 * api does at CONFIRM. The admin's side (review, every worker's list) is in admin-money.ts; the
 * seed below already has settlements in every status.
 * Rules come from @mistri/shared (calculateCommission, isCommissionOverdue), like the api.
 */
import {
  DEFAULT_COMMISSION_SETTINGS,
  buildUploadKey,
  calculateCommission,
  commissionSchema,
  commissionsResponseSchema,
  createSettlementBodySchema,
  dataResponse,
  dhakaDayRangeToUtc,
  dhakaMonthKey,
  effectiveCommissionRate,
  isCommissionOverdue,
  isUploadKeyOwnedBy,
  listCommissionsQuerySchema,
  paymentAccountsSchema,
  resolveEarningsRange,
  settlementSchema,
  sumEarnings,
  type Commission,
  type CommissionSettings,
  type EarningsQuery,
  type EarningsResponse,
  type PaymentAccounts,
  type Settlement,
  type SettlementStatus,
  type Skill,
} from '@mistri/shared';

import { MOCK_SKILLS } from './catalog-data';
import {
  badUploadKey,
  fail,
  ok,
  page,
  uploadUrl,
  validationError,
  type MockResult,
  type StoredBooking,
} from './bookings';

export interface StoredCommission extends Omit<Commission, 'settlementStatus'> {
  workerId: string;
  /** The latest settlement that covered it; its status is the commission's settlementStatus. */
  settlementId: string | null;
}

export interface StoredSettlement extends Omit<Settlement, 'proofUrl'> {
  proofKey: string | null;
}

export interface MoneyStore {
  commissions: StoredCommission[];
  settlements: StoredSettlement[];
  /** Edited by the admin (admin-money.ts). */
  settings: CommissionSettings;
  paymentAccounts: PaymentAccounts;
}

/** Made-up platform accounts (no real numbers). Rocket is left out to show a missing method. */
const MOCK_PAYMENT_ACCOUNTS: PaymentAccounts = paymentAccountsSchema.parse({
  BKASH: { number: '+8801300000900', type: 'PERSONAL' },
  NAGAD: { number: '+8801300000901', type: 'MERCHANT' },
  BANK_TRANSFER: {
    bankName: 'নকল ব্যাংক লিমিটেড',
    branch: 'ফুলবাড়িয়া শাখা',
    accountName: 'মিস্ত্রী ২৪/৭ (নকল)',
    accountNumber: '0000123456789',
    routingNumber: '000000000',
  },
});

const DAY = 24 * 60 * 60 * 1000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const skill = (id: number): Skill => MOCK_SKILLS.find((s) => s.id === id) ?? MOCK_SKILLS[0]!;

interface SeedRow {
  n: number;
  /** A seeded booking's id (bookings.ts), or a made-up older booking. */
  booking?: { id: string; bookingNo: string };
  skillId: number;
  baseAmount: number;
  rateBps?: number;
  daysAgo: number;
  status: Commission['status'];
  settlementId?: string;
}

function commission(workerId: string, row: SeedRow): StoredCommission {
  const rateBps = row.rateBps ?? DEFAULT_COMMISSION_SETTINGS.defaultRateBps;
  const at = ago(row.daysAgo * DAY);
  const n = String(row.n).padStart(2, '0');
  return {
    id: `0193b3c4-0000-7000-8000-0000000060${n}`,
    bookingId: row.booking?.id ?? `0193b3c4-0000-7000-8000-0000000070${n}`,
    bookingNo: row.booking?.bookingNo ?? `B26-0000${n}`,
    skill: skill(row.skillId),
    confirmedAt: at,
    baseAmount: row.baseAmount,
    rateBps,
    amount: calculateCommission(row.baseAmount, rateBps),
    status: row.status,
    settlementId: row.settlementId ?? null,
    createdAt: at,
    workerId,
  };
}

function settlement(
  id: string,
  workerId: string,
  fields: Pick<StoredSettlement, 'method' | 'trxId' | 'senderAccount' | 'status' | 'note'> & {
    daysAgo: number;
  },
  covers: StoredCommission[],
): StoredSettlement {
  const mine = covers.filter((c) => c.settlementId === id);
  const createdAt = ago(fields.daysAgo * DAY);
  return {
    id,
    workerId,
    amount: mine.reduce((total, c) => total + c.amount, 0),
    method: fields.method,
    trxId: fields.trxId,
    senderAccount: fields.senderAccount,
    proofKey: null,
    status: fields.status,
    note: fields.note,
    commissionIds: mine.map((c) => c.id),
    verifiedAt: fields.status === 'PENDING' ? null : ago(fields.daysAgo * DAY - DAY / 2),
    createdAt,
  };
}

/**
 * Karim (approved worker 102): dues within the limits, one payment waiting for the admin, one
 * rejected (those dues can be paid again), paid and waived ones. Rafiq (105): old dues, overdue,
 * one of them paid with a screenshot and waiting for the admin.
 */
export function seedMoney(
  karim: { workerId: string; phone: string; confirmedBooking: StoredBooking | undefined },
  rafiq: { workerId: string; userId: string; phone: string },
): MoneyStore {
  const verified = '0193b3c4-0000-7000-8000-000000008001';
  const pending = '0193b3c4-0000-7000-8000-000000008002';
  const rejected = '0193b3c4-0000-7000-8000-000000008003';
  const rafiqPending = '0193b3c4-0000-7000-8000-000000008004';
  const confirmed = karim.confirmedBooking;
  const karimRows: SeedRow[] = [
    {
      n: 10,
      booking: confirmed && { id: confirmed.id, bookingNo: confirmed.bookingNo },
      skillId: confirmed?.skill.id ?? 1,
      baseAmount: confirmed?.finalAmount ?? 80_000,
      daysAgo: 12,
      status: 'DUE',
    },
    { n: 88, skillId: 2, baseAmount: 250_000, daysAgo: 5, status: 'DUE' },
    { n: 85, skillId: 6, baseAmount: 420_000, daysAgo: 8, status: 'DUE', settlementId: pending },
    { n: 83, skillId: 1, baseAmount: 120_000, daysAgo: 10, status: 'DUE', settlementId: pending },
    {
      n: 80,
      skillId: 3,
      baseAmount: 600_000,
      rateBps: 800,
      daysAgo: 18,
      status: 'DUE',
      settlementId: rejected,
    },
    { n: 72, skillId: 1, baseAmount: 150_000, daysAgo: 45, status: 'PAID', settlementId: verified },
    { n: 70, skillId: 4, baseAmount: 300_000, daysAgo: 40, status: 'PAID', settlementId: verified },
    { n: 68, skillId: 1, baseAmount: 95_000, daysAgo: 38, status: 'PAID', settlementId: verified },
    { n: 66, skillId: 5, baseAmount: 60_000, daysAgo: 25, status: 'WAIVED' },
  ];
  const rafiqRows: SeedRow[] = [
    { n: 52, skillId: 1, baseAmount: 1_000_000, daysAgo: 40, status: 'DUE' },
    { n: 54, skillId: 1, baseAmount: 900_000, daysAgo: 35, status: 'DUE' },
    {
      n: 56,
      skillId: 2,
      baseAmount: 600_000,
      daysAgo: 32,
      status: 'DUE',
      settlementId: rafiqPending,
    },
  ];
  const commissions = [
    ...karimRows.map((row) => commission(karim.workerId, row)),
    ...rafiqRows.map((row) => commission(rafiq.workerId, row)),
  ];
  const wallet = karim.phone;
  return {
    settings: { ...DEFAULT_COMMISSION_SETTINGS },
    paymentAccounts: MOCK_PAYMENT_ACCOUNTS,
    commissions,
    settlements: [
      settlement(
        verified,
        karim.workerId,
        {
          method: 'BKASH',
          trxId: 'BK7XQ2M9LP',
          senderAccount: wallet,
          status: 'VERIFIED',
          note: null,
          daysAgo: 30,
        },
        commissions,
      ),
      settlement(
        rejected,
        karim.workerId,
        {
          method: 'NAGAD',
          trxId: 'NG4T8R2W6Z',
          senderAccount: wallet,
          status: 'REJECTED',
          note: 'এই TrxID-এর টাকা আমাদের অ্যাকাউন্টে আসেনি',
          daysAgo: 6,
        },
        commissions,
      ),
      settlement(
        pending,
        karim.workerId,
        {
          method: 'BKASH',
          trxId: 'BK9C3D5F7H',
          senderAccount: wallet,
          status: 'PENDING',
          note: null,
          daysAgo: 1,
        },
        commissions,
      ),
      {
        ...settlement(
          rafiqPending,
          rafiq.workerId,
          {
            method: 'NAGAD',
            trxId: 'NG6H2J8K4M',
            senderAccount: rafiq.phone,
            status: 'PENDING',
            note: 'বাকি টাকা আগামী সপ্তাহে পাঠাব',
            daysAgo: 2,
          },
          commissions,
        ),
        proofKey: buildUploadKey(
          'PAYMENT_PROOF',
          rafiq.userId,
          '0193b3c4-0000-7000-8000-000000009001',
        ),
      },
    ],
  };
}

/** CONFIRM adds the commission at the default rate (the fake skills have no own rate). */
export function recordCommission(store: MoneyStore, booking: StoredBooking): void {
  if (!booking.worker || booking.finalAmount === null || !booking.confirmedAt) return;
  const ownRate = MOCK_SKILLS.find((s) => s.id === booking.skill.id)?.commissionRateBps;
  const rateBps = effectiveCommissionRate(ownRate, store.settings.defaultRateBps);
  store.commissions.unshift({
    id: crypto.randomUUID(),
    bookingId: booking.id,
    bookingNo: booking.bookingNo,
    skill: booking.skill,
    confirmedAt: booking.confirmedAt,
    baseAmount: booking.finalAmount,
    rateBps,
    amount: calculateCommission(booking.finalAmount, rateBps),
    status: 'DUE',
    settlementId: null,
    createdAt: booking.confirmedAt,
    workerId: booking.worker.id,
  });
}

// ── Reading ─────────────────────────────────────────────────────────────

export function settlementStatusOf(
  store: MoneyStore,
  c: StoredCommission,
): SettlementStatus | null {
  return store.settlements.find((s) => s.id === c.settlementId)?.status ?? null;
}

function view(store: MoneyStore, c: StoredCommission): Commission {
  // parse() drops the fields the api never sends (workerId, settlementId).
  return commissionSchema.parse({ ...c, settlementStatus: settlementStatusOf(store, c) });
}

/** Totals of all the worker's DUE commissions, whatever the filter. */
export function dueSummary(store: MoneyStore, workerId: string) {
  const due = store.commissions.filter((c) => c.workerId === workerId && c.status === 'DUE');
  const dueTotal = due.reduce((total, c) => total + c.amount, 0);
  const oldestDueAt =
    due.map((c) => c.createdAt).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
  const overdue = isCommissionOverdue({ dueTotal, oldestDueAt }, store.settings, new Date());
  return { dueTotal, dueCount: due.length, oldestDueAt, overdue };
}

/** Every month key from `from` to `to`, oldest first. */
function monthsBetween(from: string, to: string): string[] {
  const [year, month] = from.split('-').map(Number) as [number, number];
  const months: string[] = [];
  for (let i = 0; ; i += 1) {
    const key = new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7);
    if (key > to.slice(0, 7)) return months;
    months.push(key);
  }
}

/** GET /workers/me/earnings: each commission row is one confirmed job; a WAIVED one costs 0. */
export function earningsReport(
  store: MoneyStore,
  workerId: string,
  query: EarningsQuery,
): EarningsResponse {
  const range = resolveEarningsRange(query, new Date());
  const { start, end } = dhakaDayRangeToUtc(range.from, range.to);
  const inRange = (iso: string) => {
    const at = Date.parse(iso);
    return at >= start.getTime() && at < end.getTime();
  };
  const jobs = store.commissions
    .filter((c) => c.workerId === workerId && inRange(c.confirmedAt))
    .map((c) => ({
      month: dhakaMonthKey(c.confirmedAt),
      finalAmount: c.baseAmount,
      commission: c.status === 'WAIVED' ? 0 : c.amount,
    }));
  return {
    range,
    summary: sumEarnings(jobs),
    months: monthsBetween(range.from, range.to).map((month) => ({
      month,
      ...sumEarnings(jobs.filter((job) => job.month === month)),
    })),
    payments: store.settlements
      .filter((s) => s.workerId === workerId && inRange(s.createdAt))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map(({ id, amount, method, trxId, status, createdAt, verifiedAt }) => ({
        id,
        amount,
        method,
        trxId,
        status,
        createdAt,
        verifiedAt,
      })),
  };
}

// ── Paying ──────────────────────────────────────────────────────────────

function createSettlement(
  store: MoneyStore,
  body: unknown,
  viewer: { userId: string; workerId: string },
): MockResult {
  const parsed = createSettlementBodySchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error.issues);
  const data = parsed.data;
  if (!store.paymentAccounts[data.method]) {
    return validationError([
      {
        code: 'custom',
        path: ['method'],
        message: 'এই মাধ্যমে এখন টাকা নেওয়া হয় না',
        input: data.method,
      },
    ]);
  }
  const chosen = data.commissionIds.map((id) =>
    store.commissions.find((c) => c.id === id && c.workerId === viewer.workerId),
  );
  const payable = (c: StoredCommission | undefined): c is StoredCommission =>
    c !== undefined && c.status === 'DUE' && settlementStatusOf(store, c) !== 'PENDING';
  if (!chosen.every(payable)) {
    return fail(
      409,
      'COMMISSION_NOT_DUE',
      'বাছাই করা বকেয়ার কোনোটা আর পরিশোধের মতো নেই। তালিকাটা আবার দেখুন।',
    );
  }
  const sum = chosen.reduce((total, c) => total + c.amount, 0);
  if (sum !== data.amount) {
    return fail(400, 'SETTLEMENT_AMOUNT_MISMATCH', 'টাকার পরিমাণ বাছাই করা বকেয়ার যোগফলের সমান নয়');
  }
  if (store.settlements.some((s) => s.trxId === data.trxId && s.status !== 'REJECTED')) {
    return fail(409, 'TRX_ID_ALREADY_USED', 'এই TrxID দিয়ে আগেই পরিশোধ জমা হয়েছে');
  }
  if (data.proofKey && !isUploadKeyOwnedBy(data.proofKey, 'PAYMENT_PROOF', viewer.userId)) {
    return badUploadKey(['proofKey'], data.proofKey);
  }
  const created: StoredSettlement = {
    id: crypto.randomUUID(),
    workerId: viewer.workerId,
    amount: data.amount,
    method: data.method,
    trxId: data.trxId,
    senderAccount: data.senderAccount,
    proofKey: data.proofKey ?? null,
    status: 'PENDING',
    note: data.note ?? null,
    commissionIds: data.commissionIds,
    verifiedAt: null,
    createdAt: new Date().toISOString(),
  };
  store.settlements.unshift(created);
  for (const c of chosen) c.settlementId = created.id;
  const proofUrl = created.proofKey
    ? // A private file: the real api answers with a short-lived signed link.
      uploadUrl(created.proofKey)
    : null;
  return ok(dataResponse(settlementSchema), { data: { ...created, proofUrl } }, 201);
}

// ── Routes ──────────────────────────────────────────────────────────────

/** null when the path is not a money route. `workerId` is set only for an approved worker. */
export function moneyRoute(
  method: string,
  path: string,
  body: unknown,
  query: Record<string, unknown>,
  viewer: { userId: string; workerId: string | null },
  store: MoneyStore,
): MockResult | null {
  if (method === 'GET' && path === '/payment-accounts') {
    return ok(dataResponse(paymentAccountsSchema), { data: store.paymentAccounts });
  }
  const isList = method === 'GET' && path === '/commissions';
  const isPay = method === 'POST' && path === '/commissions/settlements';
  if (!isList && !isPay) return null;
  if (viewer.workerId === null) return fail(403, 'FORBIDDEN', 'শুধু অনুমোদিত মিস্ত্রীদের জন্য');
  const workerId = viewer.workerId;
  if (isPay) return createSettlement(store, body, { userId: viewer.userId, workerId });

  const parsed = listCommissionsQuerySchema.safeParse(query);
  if (!parsed.success) return validationError(parsed.error.issues);
  const rows = store.commissions
    .filter(
      (c) => c.workerId === workerId && (!parsed.data.status || c.status === parsed.data.status),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((c) => view(store, c));
  const { data, meta } = page(rows, parsed.data);
  return ok(commissionsResponseSchema, {
    data,
    meta: { ...meta, ...dueSummary(store, workerId) },
  });
}
