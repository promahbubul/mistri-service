/**
 * Fake /admin/audit-logs for the MSW handlers: a fixed list. What is changed in the fake app is not
 * added to it; the real api writes its entries itself.
 */
import {
  adminListAuditLogsQuerySchema,
  auditLogSchema,
  paginatedResponse,
  type AuditAction,
  type AuditEntity,
  type AuditLog,
} from '@mistri/shared';

import { ok, page, validationError, type MockResult } from './bookings';

const HOUR = 60 * 60 * 1000;
const uuid = (end: number) => `0193b3c4-0000-7000-8000-${String(end).padStart(12, '0')}`;

const ADMIN = { id: uuid(100), name: 'নকল অ্যাডমিন', role: 'ADMIN' } as const;
const CUSTOMER = { id: uuid(101), name: 'নকল গ্রাহক', role: 'CUSTOMER' } as const;
const WORKER = { id: uuid(102), name: 'নকল মিস্ত্রী', role: 'WORKER' } as const;
const WORKER_ID = uuid(1102);
const BOOKING_ID = uuid(5011);

type Seed = [
  actor: AuditLog['actor'],
  action: AuditAction,
  entity: AuditEntity,
  entityId: string,
  before: unknown,
  after: unknown,
];

/** Newest first, with the values the real api stores for each action. */
const SEEDS: Seed[] = [
  [ADMIN, 'WORKER_NID_VIEWED', 'Worker', WORKER_ID, null, null],
  [
    ADMIN,
    'SETTING_UPDATED',
    'AppSetting',
    'commission',
    { defaultRateBps: 1_000, dueLimitPoisha: 500_000 },
    { defaultRateBps: 1_250, dueLimitPoisha: 300_000 },
  ],
  [
    ADMIN,
    'SETTING_UPDATED',
    'AppSetting',
    'payment_accounts',
    { BKASH: { number: '+8801300000110', type: 'PERSONAL' } },
    {
      BKASH: { number: '+8801300000110', type: 'MERCHANT' },
      NAGAD: { number: '+8801300000111', type: 'PERSONAL' },
    },
  ],
  [
    ADMIN,
    'SETTING_UPDATED',
    'AppSetting',
    'shop',
    { homeDeliveryFee: 6_000 },
    { homeDeliveryFee: 5_000 },
  ],
  [
    ADMIN,
    'USER_PASSWORD_RESET',
    'User',
    CUSTOMER.id,
    { mustChangePassword: false, lockedUntil: '2026-12-10T09:30:00.000Z' },
    { mustChangePassword: true, lockedUntil: null },
  ],
  [
    ADMIN,
    'PRODUCT_UPDATED',
    'Product',
    uuid(9001),
    { price: 4_500, stock: 120 },
    { price: 4_800, stock: 200 },
  ],
  [
    ADMIN,
    'SKILL_UPDATED',
    'Skill',
    '2',
    { id: 2, nameBn: 'প্লাম্বার', commissionRateBps: null, isActive: true },
    { id: 2, nameBn: 'প্লাম্বার', commissionRateBps: 800, isActive: true },
  ],
  [
    ADMIN,
    'AREA_CREATED',
    'Area',
    '3',
    null,
    { id: 3, nameBn: 'ওয়ার্ড ২', nameEn: 'Ward 2', type: 'WARD', parentId: 1, isActive: true },
  ],
  [
    ADMIN,
    'SETTLEMENT_VERIFIED',
    'CommissionSettlement',
    uuid(8001),
    { status: 'PENDING' },
    { status: 'VERIFIED' },
  ],
  [
    WORKER,
    'SETTLEMENT_SUBMITTED',
    'CommissionSettlement',
    uuid(8001),
    null,
    { amount: 24_000, method: 'BKASH', trxId: 'MOCK8N7A6D', commissionIds: [uuid(6001)] },
  ],
  [
    ADMIN,
    'COMMISSION_WAIVED',
    'Commission',
    uuid(6002),
    { status: 'DUE', amount: 12_000 },
    { status: 'WAIVED', reason: 'গ্রাহক টাকা ফেরত নিয়েছেন' },
  ],
  [
    ADMIN,
    'COMPLAINT_STATUS_CHANGED',
    'Complaint',
    uuid(7001),
    { status: 'IN_PROGRESS' },
    { status: 'RESOLVED', resolution: 'মিস্ত্রী আবার গিয়ে কাজ ঠিক করেছেন' },
  ],
  [
    ADMIN,
    'ORDER_PAYMENT_VERIFIED',
    'Order',
    uuid(10_200),
    { paymentStatus: 'PENDING', trxId: 'MOCK5K2P9Q' },
    { paymentStatus: 'PAID' },
  ],
  [
    null,
    'COMMISSION_CREATED',
    'Commission',
    uuid(6003),
    null,
    {
      bookingId: BOOKING_ID,
      workerId: WORKER_ID,
      paymentMethod: 'CASH',
      baseAmount: 240_000,
      rateBps: 1_000,
      amount: 24_000,
    },
  ],
  [
    CUSTOMER,
    'BOOKING_CONFIRM',
    'Booking',
    BOOKING_ID,
    { status: 'COMPLETED', workerId: WORKER_ID },
    { status: 'CONFIRMED', workerId: WORKER_ID },
  ],
  [
    WORKER,
    'BOOKING_COMPLETE',
    'Booking',
    BOOKING_ID,
    { status: 'IN_PROGRESS', workerId: WORKER_ID },
    { status: 'COMPLETED', workerId: WORKER_ID },
  ],
  [
    ADMIN,
    'BOOKING_ASSIGN',
    'Booking',
    BOOKING_ID,
    { status: 'PENDING', workerId: null },
    { status: 'ASSIGNED', workerId: WORKER_ID, note: 'কাছাকাছি থাকেন' },
  ],
  [
    ADMIN,
    'WORKER_APPROVE',
    'Worker',
    WORKER_ID,
    { status: 'PENDING_VERIFICATION', availability: 'OFFLINE' },
    { status: 'APPROVED', availability: 'AVAILABLE', workerCode: 'M-1001' },
  ],
  [
    WORKER,
    'WORKER_APPLIED',
    'Worker',
    WORKER_ID,
    null,
    { status: 'PENDING_VERIFICATION', role: 'WORKER' },
  ],
  // Enough for a second page.
  ...Array.from({ length: 12 }, (_, i): Seed => [
    ADMIN,
    'PRODUCT_UPDATED',
    'Product',
    uuid(9001 + (i % 6)),
    { stock: 100 - i },
    { stock: 150 - i },
  ]),
];

const START = Date.now();
const LOGS: AuditLog[] = SEEDS.map(([actor, action, entity, entityId, before, after], index) => ({
  id: uuid(90_000 + SEEDS.length - index),
  actor,
  action,
  entity,
  entityId,
  before,
  after,
  // An address reserved for examples (RFC 5737), never a real one.
  ip: actor ? '192.0.2.10' : null,
  userAgent: actor ? 'Mozilla/5.0 (Linux; Android 14) Chrome/140.0 Mobile' : null,
  createdAt: new Date(START - (index * 7 + 1) * HOUR).toISOString(),
}));

/** The caller checks that the user is an admin. */
export function adminAuditRoute(search: URLSearchParams): MockResult {
  const parsed = adminListAuditLogsQuerySchema.safeParse(Object.fromEntries(search));
  if (!parsed.success) return validationError(parsed.error.issues);
  const { action, entity, entityId, actorId, from, to } = parsed.data;
  const found = LOGS.filter(
    (log) =>
      (!action || log.action === action) &&
      (!entity || log.entity === entity) &&
      (!entityId || log.entityId === entityId) &&
      (!actorId || log.actor?.id === actorId) &&
      (!from || log.createdAt >= from) &&
      (!to || log.createdAt < to),
  );
  return ok(paginatedResponse(auditLogSchema), page(found, parsed.data));
}
