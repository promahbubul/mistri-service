/**
 * Domain enums shared by api, web and mobile.
 * Values MUST match the Prisma enums in apps/api/prisma/schema.prisma
 * (enforced by apps/api/src/db/enums-sync.test.ts).
 */
import { z } from 'zod';

export const ROLES = ['CUSTOMER', 'WORKER', 'ADMIN', 'MANAGER'] as const;
export const USER_STATUSES = ['ACTIVE', 'BLOCKED', 'DELETED'] as const;
export const WORKER_STATUSES = [
  'PENDING_VERIFICATION',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
  'BLOCKED',
] as const;
export const AVAILABILITIES = ['ONLINE', 'OFFLINE', 'BUSY', 'ON_LEAVE'] as const;
export const AREA_TYPES = ['MUNICIPALITY', 'UNION', 'WARD', 'VILLAGE', 'BAZAR'] as const;
export const MEDIA_TYPES = ['IMAGE', 'VIDEO'] as const;
export const BOOKING_STATUSES = [
  'PENDING',
  'ASSIGNED',
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED',
  'CONFIRMED',
  'DISPUTED',
  'CANCELLED',
] as const;
export const BOOKING_MEDIA_KINDS = ['REQUEST', 'BEFORE', 'AFTER'] as const;
export const PAYMENT_METHODS = ['CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK_TRANSFER'] as const;
export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'] as const;
export const COMMISSION_STATUSES = ['DUE', 'PAID', 'WAIVED'] as const;
export const SETTLEMENT_STATUSES = ['PENDING', 'VERIFIED', 'REJECTED'] as const;
export const COMPLAINT_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED'] as const;
export const DEVICE_PLATFORMS = ['ANDROID', 'IOS', 'WEB'] as const;
// shop (decision 0006)
export const ORDER_STATUSES = [
  'PLACED',
  'CONFIRMED',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;
export const DELIVERY_METHODS = ['PICKUP', 'HOME_DELIVERY'] as const;
export const PRODUCT_UNITS = ['PIECE', 'METER', 'KG', 'FOOT', 'LITER', 'BAG', 'SET'] as const;
// engineers (decision 0008)
export const SKILL_GROUPS = ['MISTRI', 'ENGINEER'] as const;

export const roleSchema = z.enum(ROLES).meta({ id: 'Role' });
export const userStatusSchema = z.enum(USER_STATUSES).meta({ id: 'UserStatus' });
export const workerStatusSchema = z.enum(WORKER_STATUSES).meta({ id: 'WorkerStatus' });
export const availabilitySchema = z.enum(AVAILABILITIES).meta({ id: 'Availability' });
export const areaTypeSchema = z.enum(AREA_TYPES).meta({ id: 'AreaType' });
export const mediaTypeSchema = z.enum(MEDIA_TYPES).meta({ id: 'MediaType' });
export const bookingStatusSchema = z.enum(BOOKING_STATUSES).meta({ id: 'BookingStatus' });
export const bookingMediaKindSchema = z.enum(BOOKING_MEDIA_KINDS).meta({ id: 'BookingMediaKind' });
export const paymentMethodSchema = z.enum(PAYMENT_METHODS).meta({ id: 'PaymentMethod' });
export const paymentStatusSchema = z.enum(PAYMENT_STATUSES).meta({ id: 'PaymentStatus' });
export const commissionStatusSchema = z.enum(COMMISSION_STATUSES).meta({ id: 'CommissionStatus' });
export const settlementStatusSchema = z.enum(SETTLEMENT_STATUSES).meta({ id: 'SettlementStatus' });
export const complaintStatusSchema = z.enum(COMPLAINT_STATUSES).meta({ id: 'ComplaintStatus' });
export const devicePlatformSchema = z.enum(DEVICE_PLATFORMS).meta({ id: 'DevicePlatform' });
export const orderStatusSchema = z.enum(ORDER_STATUSES).meta({ id: 'OrderStatus' });
export const deliveryMethodSchema = z.enum(DELIVERY_METHODS).meta({ id: 'DeliveryMethod' });
export const productUnitSchema = z.enum(PRODUCT_UNITS).meta({ id: 'ProductUnit' });
export const skillGroupSchema = z.enum(SKILL_GROUPS).meta({ id: 'SkillGroup' });

export type Role = (typeof ROLES)[number];

/** Booking, worker and order rules name the staff side "ADMIN"; a MANAGER acts as it. */
export function actingRole(role: Role): Role {
  return role === 'MANAGER' ? 'ADMIN' : role;
}
export type UserStatus = (typeof USER_STATUSES)[number];
export type WorkerStatus = (typeof WORKER_STATUSES)[number];
export type Availability = (typeof AVAILABILITIES)[number];
export type AreaType = (typeof AREA_TYPES)[number];
export type MediaType = (typeof MEDIA_TYPES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type BookingMediaKind = (typeof BOOKING_MEDIA_KINDS)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];
export type ProductUnit = (typeof PRODUCT_UNITS)[number];
export type SkillGroup = (typeof SKILL_GROUPS)[number];
