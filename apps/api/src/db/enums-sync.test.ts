/**
 * Guards against drift: every Prisma enum must have exactly the same values as
 * its counterpart in src/contracts (which web and mobile use).
 */
import * as shared from '../contracts/index.ts';
import { describe, expect, it } from 'vitest';

import * as prisma from './generated/prisma/enums.ts';

const pairs: [name: string, prismaEnum: Record<string, string>, sharedValues: readonly string[]][] =
  [
    ['Role', prisma.Role, shared.ROLES],
    ['UserStatus', prisma.UserStatus, shared.USER_STATUSES],
    ['WorkerStatus', prisma.WorkerStatus, shared.WORKER_STATUSES],
    ['Availability', prisma.Availability, shared.AVAILABILITIES],
    ['AreaType', prisma.AreaType, shared.AREA_TYPES],
    ['MediaType', prisma.MediaType, shared.MEDIA_TYPES],
    ['BookingStatus', prisma.BookingStatus, shared.BOOKING_STATUSES],
    ['BookingMediaKind', prisma.BookingMediaKind, shared.BOOKING_MEDIA_KINDS],
    ['PaymentMethod', prisma.PaymentMethod, shared.PAYMENT_METHODS],
    ['PaymentStatus', prisma.PaymentStatus, shared.PAYMENT_STATUSES],
    ['CommissionStatus', prisma.CommissionStatus, shared.COMMISSION_STATUSES],
    ['SettlementStatus', prisma.SettlementStatus, shared.SETTLEMENT_STATUSES],
    ['ComplaintStatus', prisma.ComplaintStatus, shared.COMPLAINT_STATUSES],
    ['ContactTopic', prisma.ContactTopic, shared.CONTACT_TOPICS],
    ['ContactMessageStatus', prisma.ContactMessageStatus, shared.CONTACT_MESSAGE_STATUSES],
    ['DevicePlatform', prisma.DevicePlatform, shared.DEVICE_PLATFORMS],
    ['OrderStatus', prisma.OrderStatus, shared.ORDER_STATUSES],
    ['DeliveryMethod', prisma.DeliveryMethod, shared.DELIVERY_METHODS],
    ['ProductUnit', prisma.ProductUnit, shared.PRODUCT_UNITS],
    ['SkillGroup', prisma.SkillGroup, shared.SKILL_GROUPS],
    ['OtpPurpose', prisma.OtpPurpose, shared.OTP_PURPOSES],
    ['SmsPurpose', prisma.SmsPurpose, shared.SMS_PURPOSES],
    ['SmsStatus', prisma.SmsStatus, shared.SMS_STATUSES],
    ['AccessBlockKind', prisma.AccessBlockKind, shared.ACCESS_BLOCK_KINDS],
    ['AccessBlockEffect', prisma.AccessBlockEffect, shared.ACCESS_BLOCK_EFFECTS],
    ['AccessBlockReason', prisma.AccessBlockReason, shared.ACCESS_BLOCK_REASONS],
  ];

describe('Prisma enums ↔ src/contracts', () => {
  it('covers every Prisma enum', () => {
    const prismaEnumNames = Object.keys(prisma).sort();
    expect(pairs.map(([name]) => name).sort()).toEqual(prismaEnumNames);
  });

  it.each(pairs)('%s has the same values', (_name, prismaEnum, sharedValues) => {
    expect([...sharedValues].sort()).toEqual(Object.values(prismaEnum).sort());
  });
});
