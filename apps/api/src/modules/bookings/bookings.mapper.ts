import type { Prisma } from '../../db/index.ts';
import {
  availableActions,
  canSeeContact,
  type Booking,
  type BookingMedia,
  type BookingStatus,
  type BookingSummary,
  type BookingWorker,
  type Role,
  type UploadPurpose,
} from '../../contracts/index.ts';

import type { Storage } from '../../lib/storage.ts';

const workerSelect = {
  id: true,
  workerCode: true,
  user: { select: { name: true, phone: true, avatarKey: true } },
} satisfies Prisma.WorkerSelect;

/** Everything a list row needs, in one query. */
export const bookingSummaryInclude = {
  skill: true,
  area: true,
  worker: { select: workerSelect },
} satisfies Prisma.BookingInclude;

/** Everything the detail view needs, in one query. */
export const bookingDetailInclude = {
  ...bookingSummaryInclude,
  customer: { select: { id: true, name: true, phone: true } },
  requestedWorker: { select: workerSelect },
  media: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  statusLogs: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { changedBy: { select: { id: true, name: true, role: true } } },
  },
} satisfies Prisma.BookingInclude;

export type BookingSummaryRow = Prisma.BookingGetPayload<{ include: typeof bookingSummaryInclude }>;
export type BookingDetailRow = Prisma.BookingGetPayload<{ include: typeof bookingDetailInclude }>;
type WorkerRow = Prisma.WorkerGetPayload<{ select: typeof workerSelect }>;

type Urls = Pick<Storage, 'tryPublicUrl' | 'tryPrivateUrl'>;

const MEDIA_PURPOSE: Record<BookingMedia['kind'], UploadPurpose> = {
  REQUEST: 'BOOKING_REQUEST',
  BEFORE: 'BOOKING_BEFORE',
  AFTER: 'BOOKING_AFTER',
};

function toBookingWorker(
  row: WorkerRow | null,
  status: BookingStatus,
  role: Role,
  urls: Urls,
): BookingWorker | null {
  if (!row) return null;
  return {
    id: row.id,
    workerCode: row.workerCode,
    name: row.user.name,
    avatarUrl: urls.tryPublicUrl(row.user.avatarKey),
    phone: canSeeContact(status, role) ? row.user.phone : null,
  };
}

/** `role` is the viewer's: it decides whether phone numbers are shown. */
export function toBookingSummary(row: BookingSummaryRow, role: Role, urls: Urls): BookingSummary {
  return {
    id: row.id,
    bookingNo: row.bookingNo,
    status: row.status,
    skill: {
      id: row.skill.id,
      slug: row.skill.slug,
      nameBn: row.skill.nameBn,
      nameEn: row.skill.nameEn,
      icon: row.skill.icon,
    },
    area: {
      id: row.area.id,
      nameBn: row.area.nameBn,
      nameEn: row.area.nameEn,
      type: row.area.type,
      parentId: row.area.parentId,
    },
    scheduledAt: row.scheduledAt.toISOString(),
    finalAmount: row.finalAmount,
    worker: toBookingWorker(row.worker, row.status, role, urls),
    createdAt: row.createdAt.toISOString(),
  };
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

export function toBooking(row: BookingDetailRow, role: Role, urls: Urls): Booking {
  const now = new Date();
  return {
    ...toBookingSummary(row, role, urls),
    address: row.address,
    location:
      row.lat !== null && row.lng !== null
        ? { lat: row.lat.toNumber(), lng: row.lng.toNumber() }
        : null,
    description: row.description,
    customer: {
      id: row.customer.id,
      name: row.customer.name,
      phone: canSeeContact(row.status, role) ? row.customer.phone : null,
    },
    requestedWorker: toBookingWorker(row.requestedWorker, row.status, role, urls),
    // Private photos: links last 15 minutes. Without Cloudinary (local dev) they are left out.
    media: row.media.flatMap((item) => {
      const url = urls.tryPrivateUrl(item.mediaKey, MEDIA_PURPOSE[item.kind], now);
      return url
        ? [{ id: item.id, kind: item.kind, url, createdAt: item.createdAt.toISOString() }]
        : [];
    }),
    timeline: row.statusLogs.map((log) => ({
      fromStatus: log.fromStatus,
      toStatus: log.toStatus,
      changedBy: log.changedBy,
      note: log.note,
      createdAt: log.createdAt.toISOString(),
    })),
    cancelledReason: row.cancelledReason,
    assignedAt: iso(row.assignedAt),
    acceptedAt: iso(row.acceptedAt),
    startedAt: iso(row.startedAt),
    completedAt: iso(row.completedAt),
    confirmedAt: iso(row.confirmedAt),
    cancelledAt: iso(row.cancelledAt),
    actions: availableActions(row.status, role),
  };
}
