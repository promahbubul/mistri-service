/** Turns an audit entry's stored JSON into lines an admin can read. */
import {
  ANNOUNCEMENT_AUDIENCE_LABELS,
  AREA_TYPE_LABELS,
  AUDIT_ACTIONS,
  AVAILABILITY_LABELS,
  BOOKING_STATUS_LABELS,
  COMMISSION_STATUS_LABELS,
  COMPLAINT_STATUS_LABELS,
  formatTaka,
  MOBILE_WALLET_ACCOUNT_TYPE_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PRODUCT_UNIT_LABELS,
  redactAuditValue,
  ROLE_LABELS,
  SETTLEMENT_STATUS_LABELS,
  toBanglaDigits,
  WORKER_STATUS_LABELS,
  type AuditEntity,
  type AuditLog,
} from '@/contracts';

import type { Href } from 'expo-router';

import { formatRate } from '@/features/commissions/components/commission-card';
import { formatDateTime } from '@/lib/format';

type Labels = Readonly<Record<string, string>>;

/** The api names an action after what it changes: "BOOKING_ASSIGN", "SETTING_UPDATED". */
const ENTITY_OF_PREFIX: Record<string, AuditEntity> = {
  USER: 'User',
  STAFF: 'User',
  WORKER: 'Worker',
  SKILL: 'Skill',
  AREA: 'Area',
  BOOKING: 'Booking',
  COMMISSION: 'Commission',
  SETTLEMENT: 'CommissionSettlement',
  REVIEW: 'Review',
  COMPLAINT: 'Complaint',
  CONTACT: 'ContactMessage',
  SETTING: 'AppSetting',
  PRODUCT: 'Product',
  STORE: 'Store',
  ORDER: 'Order',
  SMS: 'SmsLog',
  ACCESS: 'AccessBlock',
  NOTIFICATION: 'Notification',
};

/** The actions to choose from once an entity is chosen; all of them without one. */
export const actionsOf = (entity: AuditEntity | undefined) =>
  AUDIT_ACTIONS.filter(
    (action) => !entity || ENTITY_OF_PREFIX[action.split('_')[0] ?? ''] === entity,
  );

/** The names come from stored data: "constructor" must not find Object's own. */
function lookUp<T>(labels: Readonly<Partial<Record<string, T>>>, key: string): T | undefined {
  return Object.hasOwn(labels, key) ? labels[key] : undefined;
}

/** The admin screen of what was changed, when it has one of its own. */
export function entityHref({
  entity,
  entityId,
}: Pick<AuditLog, 'entity' | 'entityId'>): Href | undefined {
  const params = { id: entityId };
  if (entity === 'Booking') return { pathname: '/booking/[id]', params };
  if (entity === 'Worker') return { pathname: '/admin-worker/[id]', params };
  if (entity === 'Order') return { pathname: '/admin-order/[id]', params };
  return undefined;
}

const SETTING_LABELS: Labels = {
  commission: 'কমিশনের নিয়ম',
  shop: 'শপ',
  payment_accounts: 'পেমেন্ট অ্যাকাউন্ট',
  sms: 'SMS',
  access: 'সাইন-আপ সীমা ও সাপোর্ট নম্বর',
};

/** Settings have a name for an id. */
export const entityIdLabel = ({ entity, entityId }: Pick<AuditLog, 'entity' | 'entityId'>) =>
  (entity === 'AppSetting' && lookUp(SETTING_LABELS, entityId)) || entityId;

const KEY_LABELS: Labels = {
  status: 'অবস্থা',
  workerId: 'মিস্ত্রীর আইডি',
  workerCode: 'মিস্ত্রীর কোড',
  bookingId: 'বুকিংয়ের আইডি',
  commissionIds: 'কমিশনের আইডি',
  note: 'নোট',
  reason: 'কারণ',
  resolution: 'সমাধান',
  amount: 'টাকা',
  baseAmount: 'বিল',
  rateBps: 'কমিশনের হার',
  commissionRateBps: 'কমিশনের হার',
  defaultRateBps: 'সাধারণ কমিশনের হার',
  dueLimitPoisha: 'বকেয়ার সীমা',
  dueMaxDays: 'বকেয়া রাখার সর্বোচ্চ দিন',
  homeDeliveryFee: 'ডেলিভারি চার্জ',
  paymentMethod: 'পেমেন্টের পদ্ধতি',
  paymentStatus: 'পেমেন্টের অবস্থা',
  method: 'পদ্ধতি',
  trxId: 'TrxID',
  availability: 'কাজের জন্য',
  role: 'ভূমিকা',
  mustChangePassword: 'পাসওয়ার্ড বদলাতে হবে',
  lockedUntil: 'লক থাকবে',
  rating: 'রেটিং',
  avgRating: 'গড় রেটিং',
  ratingCount: 'মোট রেটিং',
  comment: 'মন্তব্য',
  hiddenAt: 'লুকানোর সময়',
  title: 'শিরোনাম',
  message: 'লেখা',
  audience: 'কাদের জন্য',
  recipients: 'কতজন পেয়েছেন',
  id: 'আইডি',
  slug: 'লিংকের নাম',
  nameBn: 'বাংলা নাম',
  nameEn: 'ইংরেজি নাম',
  icon: 'আইকন',
  isActive: 'চালু',
  sortOrder: 'ক্রম',
  type: 'ধরন',
  parentId: 'কোন এলাকার ভেতরে (আইডি)',
  price: 'দাম',
  unit: 'একক',
  stock: 'স্টক',
  skillIds: 'বিভাগের আইডি',
  imageKeys: 'ছবি',
  number: 'নম্বর',
  bankName: 'ব্যাংক',
  branch: 'শাখা',
  accountName: 'অ্যাকাউন্টের নাম',
  accountNumber: 'অ্যাকাউন্ট নম্বর',
  routingNumber: 'রাউটিং নম্বর',
  ...PAYMENT_METHOD_LABELS,
};

const STATUS_LABELS: Partial<Record<string, Labels>> = {
  Worker: WORKER_STATUS_LABELS,
  Booking: BOOKING_STATUS_LABELS,
  Commission: COMMISSION_STATUS_LABELS,
  CommissionSettlement: SETTLEMENT_STATUS_LABELS,
  Complaint: COMPLAINT_STATUS_LABELS,
  Order: ORDER_STATUS_LABELS,
};

const VALUE_LABELS: Partial<Record<string, Labels>> = {
  paymentMethod: PAYMENT_METHOD_LABELS,
  method: PAYMENT_METHOD_LABELS,
  paymentStatus: PAYMENT_STATUS_LABELS,
  availability: AVAILABILITY_LABELS,
  role: ROLE_LABELS,
  audience: ANNOUNCEMENT_AUDIENCE_LABELS,
  type: { ...AREA_TYPE_LABELS, ...MOBILE_WALLET_ACCOUNT_TYPE_LABELS },
  unit: PRODUCT_UNIT_LABELS,
};

const MONEY = new Set(['amount', 'baseAmount', 'dueLimitPoisha', 'homeDeliveryFee', 'price']);
const RATES = new Set(['rateBps', 'commissionRateBps', 'defaultRateBps']);
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function show(entity: string, key: string, value: unknown): string {
  if (value === null || value === '') return 'নেই';
  if (typeof value === 'boolean') return value ? 'হ্যাঁ' : 'না';
  if (typeof value === 'number') {
    if (MONEY.has(key) && Number.isInteger(value)) return formatTaka(value);
    if (RATES.has(key)) return formatRate(value);
    return toBanglaDigits(String(value));
  }
  if (typeof value === 'string') {
    if (TIME.test(value) && !Number.isNaN(Date.parse(value))) return formatDateTime(value);
    const labels = key === 'status' ? lookUp(STATUS_LABELS, entity) : lookUp(VALUE_LABELS, key);
    return (labels && lookUp(labels, value)) ?? value;
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? 'নেই' : value.map((item) => show(entity, key, item)).join(', ');
  }
  return JSON.stringify(value);
}

export interface AuditChange {
  key: string;
  label: string;
  /** Missing when the api stored nothing for that side. */
  before?: string;
  after?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every value with the path to it: payment accounts are one object per method. */
function leaves(value: unknown, path: string[] = []): [string[], unknown][] {
  if (!isRecord(value)) return value === null && path.length === 0 ? [] : [[path, value]];
  return Object.entries(value).flatMap(([key, inner]) => leaves(inner, [...path, key]));
}

/** What an entry says: values that did not change are left out, everything else is shown. */
export function auditChanges(log: Pick<AuditLog, 'entity' | 'before' | 'after'>): AuditChange[] {
  const changes = new Map<string, AuditChange>();
  for (const side of ['before', 'after'] as const) {
    // The api hides secrets already; this keeps them off the screen even if it ever forgets one.
    for (const [path, value] of leaves(redactAuditValue(log[side]))) {
      const key = path.join('.');
      const label = path.map((part) => lookUp(KEY_LABELS, part) ?? part).join(' · ') || 'মান';
      const text = show(log.entity, path.at(-1) ?? '', value);
      changes.set(key, { ...(changes.get(key) ?? { key, label }), [side]: text });
    }
  }
  return [...changes.values()].filter(({ before, after }) => before !== after);
}
